// app/api/subscription/cancel/route.ts
import { NextResponse } from "next/server";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { prisma } from "@/lib/server/db";
import { getStripe } from "@/lib/server/stripe";
import { sendBillingEmail } from "@/lib/server/billing-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withUserAuth(async ({ user }) => {
  const sub = await prisma.subscription.findFirst({
    where: { userId: user.id, provider: "STRIPE" },
    orderBy: { updatedAt: "desc" },
  });

  if (!sub?.stripeSubscriptionId) {
    return NextResponse.json({ error: "No active Stripe subscription found" }, { status: 404 });
  }
  if (sub.cancelAtPeriodEnd) {
    return NextResponse.json({ ok: true, already: true });
  }

  const stripe = getStripe();
  await stripe.subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: true });

  await prisma.subscription.update({
    where: { id: sub.id },
    data: { cancelAtPeriodEnd: true },
  });

  // Optional: "request received" email (webhook will also send final confirmation)
  await sendBillingEmail({ userId: user.id, kind: "CANCEL_SCHEDULED", subscriptionId: sub.id });

  return NextResponse.json({ ok: true });
});
