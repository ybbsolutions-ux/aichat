// app/api/auth/facebook/callback/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { setSessionCookie } from "@/lib/server/auth";
import { UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const rawState = url.searchParams.get("state") || "/chat";

  // 1) Decode state safely
  let redirectPath: string;
  try {
    redirectPath = decodeURIComponent(rawState);
  } catch {
    redirectPath = rawState;
  }
  if (!redirectPath.startsWith("/")) {
    redirectPath = "/chat";
  }

  const redirectBase =
    process.env.AUTH_BASE_URL || url.origin || "http://localhost:3000";

  // Helper to redirect with absolute URLs
  const redirectAbs = (path: string) => {
    const target = new URL(path, redirectBase);
    return NextResponse.redirect(target);
  };

  if (!code) {
    return redirectAbs("/auth/login?error=facebook_no_code");
  }

  try {
    // 2) Exchange code for access token
    const tokenUrl = new URL(
      "https://graph.facebook.com/v21.0/oauth/access_token"
    );
    tokenUrl.searchParams.set("client_id", process.env.FACEBOOK_CLIENT_ID!);
    tokenUrl.searchParams.set("client_secret", process.env.FACEBOOK_CLIENT_SECRET!);
    tokenUrl.searchParams.set("redirect_uri", `${redirectBase}/api/auth/facebook/callback`);
    tokenUrl.searchParams.set("code", code);

    const tokenRes = await fetch(tokenUrl.toString(), { method: "GET" });
    const tokenJson = await tokenRes.json();

    if (!tokenRes.ok) {
      console.error("Facebook token error:", tokenJson);
      return redirectAbs("/auth/login?error=facebook_token");
    }

    const accessToken = tokenJson.access_token as string;

    // 3) Fetch profile
    const profileRes = await fetch(
      `https://graph.facebook.com/me?fields=id,name,email&access_token=${accessToken}`
    );
    const profile = await profileRes.json();
    console.log("Facebook profile:", profile);

    const facebookId = profile.id as string;
    const email = profile.email as string | undefined;

    if (!facebookId) {
      return redirectAbs("/auth/login?error=facebook_no_id");
    }

    // 4) Find or create user
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { facebookId },
          email ? { email } : undefined,
        ].filter(Boolean) as any,
      },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: email ?? `facebook_${facebookId}@example.local`,
          facebookId,
        },
      });
    } else if (!user.facebookId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { facebookId },
      });
    }

    // Blocked users cannot log in
    if (user.isBlocked) {
      return redirectAbs("/auth/login?error=blocked");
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

    // 5) Create session cookie
    await setSessionCookie(user.id);

    // 5.1) If this login was initiated from a guest conversation, attach it to the user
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
      console.warn("[facebook/callback] Failed to attach conversation:", e);
    }

    console.log("Facebook login OK, redirecting to:", redirectPath);

    // 6) Redirect to original page (or /chat) with absolute URL
    return redirectAbs(redirectPath);
  } catch (err) {
    console.error("Facebook callback error:", err);
    return redirectAbs("/auth/login?error=facebook_unknown");
  }
}
