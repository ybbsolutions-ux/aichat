// app/api/subscription/resume/route.ts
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
    return NextResponse.json({ error: "No Stripe subscription found" }, { status: 404 });
  }

  const stripe = getStripe();
  await stripe.subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: false });

  await prisma.subscription.update({
    where: { id: sub.id },
    data: { cancelAtPeriodEnd: false },
  });

  await sendBillingEmail({ userId: user.id, kind: "RESUMED", subscriptionId: sub.id });

  return NextResponse.json({ ok: true });
});
