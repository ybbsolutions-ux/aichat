// app/api/auth/login/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { verifyPassword, setSessionCookie } from "@/lib/server/auth";
import { headers } from "next/headers";
import { UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

function getClientMeta(h: Headers) {
  const userAgent = h.get("user-agent") ?? undefined;

  // behind proxies/load balancers, x-forwarded-for is common
  const xff = h.get("x-forwarded-for");
  const ip =
    (xff ? xff.split(",")[0].trim() : undefined) ||
    h.get("x-real-ip") ||
    undefined;

  return { ip, userAgent };
}

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // Blocked users cannot log in
    if (user.isBlocked) {
      return NextResponse.json(
        { error: "Your account is blocked. Please contact support." },
        { status: 403 }
      );
    }

    // Social account (no password)
    if (!user.password) {
      return NextResponse.json(
        {
          error:
            "This account was created with social login. Please sign in with Google or Facebook.",
        },
        { status: 400 }
      );
    }

    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const h = await headers();
    const { ip, userAgent } = getClientMeta(h);
    const now = new Date();

    // Update lastLoginAt/lastSeenAt + create usage log together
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

    await setSessionCookie(user.id);

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Something went wrong." },
      { status: 500 }
    );
  }
}
