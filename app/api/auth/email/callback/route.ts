// app/api/auth/email/callback/route.ts
import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/server/db";
import { setSessionCookie } from "@/lib/server/auth";
import { UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

function sha256(input: string) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function getClientIp(req: Request) {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim();
  return req.headers.get("x-real-ip") ?? undefined;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const redirectBase = process.env.AUTH_BASE_URL || url.origin || "http://localhost:3000";

  const redirectToChat = (conversationId?: string, extraQuery?: Record<string, string>) => {
    const target = new URL("/chat", redirectBase);
    if (conversationId) target.searchParams.set("conversationId", conversationId);
    if (extraQuery) {
      for (const [k, v] of Object.entries(extraQuery)) target.searchParams.set(k, v);
    }
    return NextResponse.redirect(target);
  };

  if (!token) {
    // Missing token → go to chat, modal can show again
    return redirectToChat(undefined, { error: "missing_token" });
  }

  try {
    const tokenHash = sha256(token);

    // Read token record first
    const record = await prisma.magicLinkToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        email: true,
        expiresAt: true,
        usedAt: true,
        conversationId: true,
      },
    });

    if (!record) return redirectToChat(undefined, { error: "invalid_token" });
    if (record.usedAt) return redirectToChat(record.conversationId, { error: "token_used" });
    if (record.expiresAt.getTime() < Date.now()) return redirectToChat(record.conversationId, { error: "token_expired" });

    // Find or create user (safe for concurrency)
    const email = record.email.trim().toLowerCase();
    let user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email },
    });

    if (user.isBlocked) {
      return redirectToChat(record.conversationId, { error: "blocked" });
    }

    const now = new Date();
    const userAgent = req.headers.get("user-agent") ?? undefined;
    const ip = getClientIp(req);

    // Important: make token "used" update atomic.
    // If another request already used it, updateMany count will be 0.
    const result = await prisma.$transaction(async (tx) => {
      const mark = await tx.magicLinkToken.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (mark.count !== 1) {
        // Someone else used it or it expired between read and write
        return { ok: false as const };
      }

      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: now, lastSeenAt: now },
      });

      await tx.usageLog.create({
        data: {
          userId: user.id,
          eventType: UsageEventType.LOGIN,
          ip,
          userAgent,
        },
      });

      // Attach guest conversation to this user (only if it was guest)
      await tx.conversation.updateMany({
        where: { id: record.conversationId, userId: null },
        data: { userId: user.id },
      });

      return { ok: true as const };
    });

    if (!result.ok) {
      return redirectToChat(record.conversationId, { error: "token_invalid" });
    }

    await setSessionCookie(user.id);

    return redirectToChat(record.conversationId);
  } catch (err) {
    console.error("[auth/email/callback] error:", err);
    return redirectToChat(undefined, { error: "internal" });
  }
}