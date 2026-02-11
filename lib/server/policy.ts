// lib/server/policy.ts
import { prisma } from "@/lib/server/db";

export type PremiumStatus = "ACTIVE" | "TRIALING" | "PAST_DUE";

export function isPremiumStatus(status: string | null | undefined): status is PremiumStatus {
  return status === "ACTIVE" || status === "TRIALING" || status === "PAST_DUE";
}

export async function getLatestSubscriptionForUser(userId: string) {
  return prisma.subscription.findFirst({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      status: true,
      plan: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
    },
  });
}

export async function getDailyChatCount(userId: string, now = new Date()) {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(startOfDay);
  endOfDay.setDate(endOfDay.getDate() + 1);

  return prisma.usageLog.count({
    where: {
      userId,
      eventType: "CHAT_MESSAGE_SENT",
      createdAt: { gte: startOfDay, lt: endOfDay },
    },
  });
}

export function getFreeDailyLimit() {
  const n = Number(process.env.FREE_DAILY_MESSAGE_LIMIT ?? "3");
  return Number.isFinite(n) && n > 0 ? n : 3;
}

export function getFreeOpenAIModelId() {
  return process.env.FREE_OPENAI_MODEL_ID ?? "gpt-4o-mini";
}
