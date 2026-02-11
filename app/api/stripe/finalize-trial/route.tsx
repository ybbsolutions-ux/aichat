// app/api/stripe/finalize-trial/route.ts
import { NextResponse } from "next/server";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { prisma } from "@/lib/server/db";
import { getStripe } from "@/lib/server/stripe";
import { PRICE_ID_MAP } from "@/lib/server/stripe-prices";
import { Plan } from "@prisma/client";
import type Stripe from "stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function findStripeCustomerByEmail(stripe: Stripe, email: string, userId: string) {
  const listed = await stripe.customers.list({ email, limit: 10 });
  const exact = listed.data.find((c) => (c as any)?.metadata?.userId === userId);
  if (exact) return exact;
  return listed.data[0] ?? null;
}

/**
 * IMPORTANT:
 * - For trial finalize we MUST use the SAME customer that owns the PaymentIntent,
 *   otherwise Stripe will throw: "This payment method belongs to another customer."
 * - So we accept a preferredCustomerId (from PI.customer) and reuse it.
 */
async function getOrCreateCustomerId(user: { id: string; email: string }, preferredCustomerId?: string | null) {
  const stripe = getStripe();

  if (preferredCustomerId) {
    try {
      const c = await stripe.customers.retrieve(preferredCustomerId);
      if (c && !("deleted" in c)) {
        const metaUserId = (c as any)?.metadata?.userId;
        if (!metaUserId) {
          await stripe.customers.update(preferredCustomerId, { metadata: { userId: user.id } });
        }
        return preferredCustomerId;
      }
    } catch {
      // fall through
    }
  }

  const lastSub = await prisma.subscription.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { stripeCustomerId: true },
  });

  if (lastSub?.stripeCustomerId) return lastSub.stripeCustomerId;

  const existing = await findStripeCustomerByEmail(stripe, user.email, user.id);
  if (existing) {
    if (!(existing as any)?.metadata?.userId) {
      await stripe.customers.update(existing.id, { metadata: { userId: user.id } });
    }
    if ((existing as any)?.metadata?.userId === user.id || !(existing as any)?.metadata?.userId) {
      return existing.id;
    }
  }

  const customer = await stripe.customers.create({
    email: user.email,
    metadata: { userId: user.id },
  });

  return customer.id;
}

export const POST = withUserAuth(async ({ req, user }) => {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const paymentIntentId = (body as any)?.paymentIntentId;

    if (!paymentIntentId || typeof paymentIntentId !== "string") {
      return NextResponse.json({ error: "Missing paymentIntentId" }, { status: 400 });
    }

    // Prevent duplicates
    const active = await prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] },
      },
      select: { id: true },
    });
    if (active) {
      return NextResponse.json({ error: "Already subscribed" }, { status: 409 });
    }

    // Retrieve PI + ensure we see customer + payment_method
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ["payment_method", "customer"],
    });
    if (!pi) return NextResponse.json({ error: "PaymentIntent not found" }, { status: 404 });

    // Verify ownership + purpose
    if ((pi.metadata as any)?.userId !== user.id || (pi.metadata as any)?.purpose !== "trial_activation_fee") {
      return NextResponse.json({ error: "Invalid PaymentIntent metadata" }, { status: 400 });
    }

    if (pi.status !== "succeeded") {
      return NextResponse.json({ error: `PaymentIntent not succeeded (${pi.status})` }, { status: 400 });
    }

    const piCustomerId = typeof pi.customer === "string" ? pi.customer : pi.customer?.id ?? null;
    const customerId = await getOrCreateCustomerId({ id: user.id, email: user.email }, piCustomerId);

    // MUST match PI.customer if PI.customer exists, otherwise you will hit the exact error you reported.
    if (piCustomerId && piCustomerId !== customerId) {
      return NextResponse.json(
        { error: "PaymentIntent customer mismatch. Please retry checkout from the beginning." },
        { status: 400 }
      );
    }

    const pmId =
      typeof pi.payment_method === "string"
        ? pi.payment_method
        : (pi.payment_method as Stripe.PaymentMethod | null)?.id ?? null;

    if (!pmId) return NextResponse.json({ error: "No payment method on PaymentIntent" }, { status: 400 });

    // Ensure PM is attached to THIS customer and set as default
    const pm = await stripe.paymentMethods.retrieve(pmId);
    const pmCustomer =
      pm && typeof (pm as any).customer === "string" ? ((pm as any).customer as string) : null;

    if (pmCustomer && pmCustomer !== customerId) {
      return NextResponse.json(
        { error: "This payment method belongs to another customer. Please try again." },
        { status: 400 }
      );
    }

    if (!pmCustomer) {
      await stripe.paymentMethods.attach(pmId, { customer: customerId });
    }

    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: pmId },
    });

    // Create the trialing subscription (7 days)
    const sub = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: PRICE_ID_MAP[Plan.MONTHLY], quantity: 1 }],
      trial_period_days: 7,
      payment_behavior: "allow_incomplete",
      payment_settings: { save_default_payment_method: "on_subscription" },
      expand: ["latest_invoice.payment_intent"],
      metadata: { userId: user.id, plan: Plan.MONTHLY, source: "trial_finalize" },
    });

    return NextResponse.json({ ok: true, subscriptionId: sub.id, customerId });
  } catch (e: any) {
    console.error("finalize-trial error:", e);
    return NextResponse.json({ error: e?.message || "Finalize trial failed" }, { status: 500 });
  }
});
