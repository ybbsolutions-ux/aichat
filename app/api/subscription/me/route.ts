// app/api/subscription/me/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { getDailyChatCount, getFreeDailyLimit, isPremiumStatus } from "@/lib/server/policy";

export const runtime = "nodejs";

export const GET = withUserAuth(async ({ user }) => {
  // Prefer the most recently-updated subscription record (webhooks keep it current)
  const sub = await prisma.subscription.findFirst({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      plan: true,
      status: true,
      provider: true,
      providerCustomerId: true,
      providerSubscriptionId: true,
      providerPlanId: true,
      stripeSubscriptionId: true,
      stripeCustomerId: true,
      currentPeriodStart: true,
      currentPeriodEnd: true,
      trialEnd: true,
      cancelAtPeriodEnd: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const now = new Date();
  const premiumByStatus = sub?.status ? isPremiumStatus(sub.status as any) : false;
  const premiumByPeriod = sub?.currentPeriodEnd ? sub.currentPeriodEnd > now : false;
  const isPremium = !!sub && premiumByStatus && premiumByPeriod;

  const dailyLimit = getFreeDailyLimit();
  const dailyUsed = await getDailyChatCount(user.id);
  const dailyRemaining = Math.max(0, dailyLimit - dailyUsed);

  return NextResponse.json({
    subscription: sub,
    isPremium,
    dailyLimit,
    dailyUsed,
    dailyRemaining,
  });
});
