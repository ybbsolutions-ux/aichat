import { prisma } from "@/lib/server/db";
import type { SubscriptionStatus } from "@prisma/client";

export type SubscriptionGateResult =
  | { ok: true; subscriptionId: string; status: SubscriptionStatus }
  | { ok: false; code: "NO_SUB" | "EXPIRED" | "INVALID_STATUS"; message: string; status?: SubscriptionStatus };

function isAllowed(status: SubscriptionStatus) {
  return status === "ACTIVE" || status === "TRIALING";
}

function denialMessage(status?: SubscriptionStatus) {
  // Use the exact wording from your spec
  if (!status) return "You need an active subscription to use this feature.";
  if (status === "CANCELED" || status === "UNPAID")
    return "Your subscription has expired.";
  if (status === "PAST_DUE")
    return "Your subscription has expired.";
  return "You need an active subscription to use this feature.";
}

/**
 * Stripe is the source of truth. We rely on DB that is updated via webhooks.
 * For MVP (Phase 0/1): allow only ACTIVE/TRIALING.
 */
export async function requireActiveSubscription(userId: string): Promise<SubscriptionGateResult> {
  const sub = await prisma.subscription.findFirst({
    where: { userId },
    orderBy: { currentPeriodEnd: "desc" },
    select: {
      id: true,
      status: true,
      currentPeriodEnd: true,
    },
  });

  if (!sub) {
    return {
      ok: false,
      code: "NO_SUB",
      message: "You need an active subscription to use this feature.",
    };
  }

  // Optional but sensible: if Stripe period ended, treat as expired
  // (This is still “Stripe truth” because currentPeriodEnd comes from Stripe.)
  if (sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() < Date.now()) {
    return {
      ok: false,
      code: "EXPIRED",
      status: sub.status,
      message: "Your subscription has expired.",
    };
  }

  if (!isAllowed(sub.status)) {
    return {
      ok: false,
      code: "INVALID_STATUS",
      status: sub.status,
      message: denialMessage(sub.status),
    };
  }

  return { ok: true, subscriptionId: sub.id, status: sub.status };
}
