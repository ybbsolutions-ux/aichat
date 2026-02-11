// app/api/me/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { withOptionalUserAuth } from "@/lib/server/auth-wrappers";
import {
  getDailyChatCount,
  getFreeDailyLimit,
  isPremiumStatus,
  getLatestSubscriptionForUser,
} from "@/lib/server/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noStoreJson(data: any, init?: { status?: number }) {
  const res = NextResponse.json(data, { status: init?.status ?? 200 });
  res.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate"
  );
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");
  return res;
}

export const GET = withOptionalUserAuth(async ({ user }) => {
  if (!user) {
    return noStoreJson({
      isAuthenticated: false,
      role: "ANONYMOUS",
      subscription: null,
    });
  }

  const now = new Date();

  const sub = await prisma.subscription.findFirst({
    where: { userId: user.id },
    orderBy: { currentPeriodEnd: "desc" },
    select: {
      id: true,
      status: true,
      plan: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
    },
  });

  const hasPremium =
    !!sub &&
    ["ACTIVE", "TRIALING", "PAST_DUE"].includes(sub.status) &&
    (sub.currentPeriodEnd ? sub.currentPeriodEnd > now : true);

  const dailyLimit = getFreeDailyLimit();
  const dailyUsed = await getDailyChatCount(user.id);
  const dailyRemaining = Math.max(0, dailyLimit - dailyUsed);

  return noStoreJson({
    isAuthenticated: true,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      isBlocked: user.isBlocked,
      preferredLanguage: user.preferredLanguage,
    },
    subscription: sub
      ? {
          id: sub.id,
          status: sub.status,
          plan: sub.plan,
          currentPeriodEnd: sub.currentPeriodEnd,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        }
      : null,
    hasPremium,
    dailyLimit,
    dailyUsed,
    dailyRemaining,
  });
});