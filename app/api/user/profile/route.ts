// app/api/user/profile/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
// import { getUserIdFromRequest } from "@/lib/server/auth";
import { SUPPORTED_LANGS, type LangCode } from "@/lib/i18n";
import type { SubscriptionStatus } from "@prisma/client";
import { withUserAuth } from "@/lib/server/auth-wrappers";

export const runtime = "nodejs";

function statusPriority(status: SubscriptionStatus) {
  // Premium statuses must win
  switch (status) {
    case "ACTIVE":
      return 1;
    case "TRIALING":
      return 2;
    case "PAST_DUE":
      return 3;
    case "UNPAID":
      return 4;
    case "CANCELED":
      return 5;
    default:
      return 99;
  }
}

export const GET = withUserAuth(async ({ user }) => {
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      email: true,
      name: true,
      preferredLanguage: true,
      createdAt: true,
      role: true,
      isBlocked: true,
    },
  });

  if (!dbUser) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Get recent subs and pick the “best” one (ACTIVE/TRIALING/PAST_DUE first)
  const subs = await prisma.subscription.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      plan: true,
      status: true,

      stripeCustomerId: true,
      stripeSubscriptionId: true,

      currentPeriodStart: true,
      currentPeriodEnd: true,
      trialEnd: true,
      cancelAtPeriodEnd: true,

      createdAt: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 10,
  });

  const subscription =
    subs
      .slice()
      .sort((a, b) => {
        const pa = statusPriority(a.status);
        const pb = statusPriority(b.status);
        if (pa !== pb) return pa - pb;

        // tie-break: later period end is better
        const ea = a.currentPeriodEnd.getTime();
        const eb = b.currentPeriodEnd.getTime();
        if (ea !== eb) return eb - ea;

        return b.updatedAt.getTime() - a.updatedAt.getTime();
      })[0] ?? null;

  return NextResponse.json({
    user: {
      ...dbUser,
      subscription,
    },
  });
});

export const POST = withUserAuth(async ({ req, user }) => {

  const body = await req.json().catch(() => null);
  const name = (body?.name ?? "").trim() as string;
  const lang = body?.preferredLanguage as string | undefined;

  const data: { name?: string | null; preferredLanguage?: string } = {};

  data.name = name.length > 0 ? name : null;

  if (lang && SUPPORTED_LANGS.includes(lang as LangCode)) {
    data.preferredLanguage = lang;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
    select: {
      id: true,
      email: true,
      name: true,
      preferredLanguage: true,
      createdAt: true,
      role: true,
      isBlocked: true,
    },
  });

  const res = NextResponse.json({ user: updated });

  if (updated.preferredLanguage) {
    res.cookies.set("lang", updated.preferredLanguage, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return res;
});
