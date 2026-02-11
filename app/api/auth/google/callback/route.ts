// app/api/auth/google/callback/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { setSessionCookie } from "@/lib/server/auth";
import { UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const rawState = url.searchParams.get("state") || "/chat";

  // Safely decode state
  let redirectPath: string;
  try {
    redirectPath = decodeURIComponent(rawState);
  } catch {
    redirectPath = rawState;
  }
  if (!redirectPath.startsWith("/")) {
    redirectPath = "/chat";
  }

  if (!code) {
    const origin =
      process.env.AUTH_BASE_URL || url.origin || "http://localhost:3000";
    return NextResponse.redirect(
      new URL("/auth/login?error=google_no_code", origin)
    );
  }

  const redirectBase =
    process.env.AUTH_BASE_URL || url.origin || "http://localhost:3000";
  const redirectUri = `${redirectBase}/api/auth/google/callback`;

  try {
    // 1) Exchange code for tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok) {
      console.error("Google token error:", tokenJson);

      const origin = redirectBase;
      return NextResponse.redirect(
        new URL("/auth/login?error=google_token", origin)
      );
    }

    const accessToken = tokenJson.access_token as string;

    // 2) Fetch profile
    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const profile = await profileRes.json();
    console.log("Google profile:", profile);

    const googleId = profile.sub as string;
    const email = profile.email as string | undefined;

    if (!googleId) {
      const origin = redirectBase;
      return NextResponse.redirect(
        new URL("/auth/login?error=google_no_id", origin)
      );
    }

    // 3) Find or create user
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { googleId },
          email ? { email } : undefined,
        ].filter(Boolean) as any,
      },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: email ?? `google_${googleId}@example.local`,
          googleId,
        },
      });
    } else if (!user.googleId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { googleId },
      });
    }

    // Blocked users cannot log in
    if (user.isBlocked) {
      const redirectUrl = new URL("/auth/login?error=blocked", redirectBase);
      return NextResponse.redirect(redirectUrl);
    }

    const now = new Date();
    const userAgent = req.headers.get("user-agent") ?? undefined;
    const xff = req.headers.get("x-forwarded-for");
    const ip =
      (xff ? xff.split(",")[0].trim() : undefined) ||
      req.headers.get("x-real-ip") ||
      undefined;

    await prisma.$transaction(async (tx) => {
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
    });

    // 4) Create session cookie
    await setSessionCookie(user.id);

    // 4.1) If this login was initiated from a guest conversation, attach it to the user
    try {
      const redirectUrlParsed = new URL(redirectPath, redirectBase);
      const conversationId = redirectUrlParsed.searchParams.get("conversationId");
      if (conversationId) {
        await prisma.conversation.updateMany({
          where: { id: conversationId, userId: null },
          data: { userId: user.id },
        });
      }
    } catch (e) {
      console.warn("[google/callback] Failed to attach conversation:", e);
    }

    console.log("Google login OK, redirecting to:", redirectPath);

    // 5) Redirect to original page (or /chat) — ABSOLUTE URL
    const redirectUrl = new URL(redirectPath, redirectBase);
    return NextResponse.redirect(redirectUrl);
  } catch (err) {
    console.error("Google callback error:", err);
    const origin =
      process.env.AUTH_BASE_URL || url.origin || "http://localhost:3000";
    return NextResponse.redirect(
      new URL("/auth/login?error=google_unknown", origin)
    );
  }
}
