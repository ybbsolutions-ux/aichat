// app/api/stripe/create-subscription/route.ts
import { NextResponse } from "next/server";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { prisma } from "@/lib/server/db";
import { getStripe } from "@/lib/server/stripe";
import { PRICE_ID_MAP } from "@/lib/server/stripe-prices";
import { Plan } from "@prisma/client";
import type Stripe from "stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isPlan(v: unknown): v is Plan {
  return v === Plan.MONTHLY || v === Plan.QUARTERLY;
}

function trialFeeAmountCents(): number {
  const raw = process.env.TRIAL_ACTIVATION_FEE_EUR || "0.99";
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 99;
  return Math.max(1, Math.round(n * 100));
}

async function findStripeCustomerByEmail(stripe: Stripe, email: string, userId: string) {
  const listed = await stripe.customers.list({ email, limit: 10 });
  const exact = listed.data.find((c) => (c as any)?.metadata?.userId === userId);
  if (exact) return exact;
  return listed.data[0] ?? null;
}

async function getOrCreateCustomerId(user: { id: string; email: string }) {
  const stripe = getStripe();

  // Prefer most recent subscription record (any status) to reuse customerId
  const lastSub = await prisma.subscription.findFirst({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      provider: true,
      providerCustomerId: true,
      stripeCustomerId: true,
    },
  });

  const knownId =
    (lastSub?.provider === "STRIPE" ? lastSub?.providerCustomerId : null) || lastSub?.stripeCustomerId;

  if (knownId) return knownId;

  // Best-effort reuse by email
  const existing = await findStripeCustomerByEmail(stripe, user.email, user.id);
  if (existing) {
    const metaUserId = (existing as any)?.metadata?.userId;
    if (!metaUserId) {
      await stripe.customers.update(existing.id, { metadata: { userId: user.id } });
      return existing.id;
    }
    if (metaUserId === user.id) return existing.id;
  }

  const created = await stripe.customers.create({
    email: user.email,
    metadata: { userId: user.id },
  });

  return created.id;
}

function hasActiveLikeStripeSub(sub: Stripe.Subscription) {
  // Treat these as "active-like" (do not allow creating a new subscription)
  return sub.status === "active" || sub.status === "trialing" || sub.status === "past_due" || sub.status === "unpaid";
}

async function customerAlreadySubscribed(stripe: Stripe, customerId: string) {
  const subs = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
  });

  return subs.data.some(hasActiveLikeStripeSub);
}

export const POST = withUserAuth(async ({ req, user }) => {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const plan = (body as any)?.plan;

    if (!isPlan(plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    // ✅ This endpoint is ONLY for first purchase (no switching).
    // DB truth
    const activeDb = await prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: { in: ["ACTIVE", "TRIALING", "PAST_DUE", "UNPAID"] },
      },
      select: { id: true },
    });

    if (activeDb) {
      return NextResponse.json({ error: "Already subscribed" }, { status: 409 });
    }

    const customerId = await getOrCreateCustomerId({ id: user.id, email: user.email });

    // Stripe truth (in case DB is behind)
    const stripeHasActive = await customerAlreadySubscribed(stripe, customerId);
    if (stripeHasActive) {
      return NextResponse.json({ error: "Already subscribed" }, { status: 409 });
    }

    // ===== MONTHLY (Free Trial): charge activation fee today via PaymentIntent =====
    if (plan === Plan.MONTHLY) {
      const amount = trialFeeAmountCents();

      const pi = await stripe.paymentIntents.create(
        {
          amount,
          currency: "eur",
          customer: customerId,
          automatic_payment_methods: { enabled: true },
          setup_future_usage: "off_session",
          description: "Trial activation fee",
          metadata: { userId: user.id, plan, purpose: "trial_activation_fee" },
        },
        {
          idempotencyKey: `trialfee_${user.id}_${customerId}_${amount}`,
        }
      );

      return NextResponse.json({
        ok: true,
        kind: "payment_intent",
        clientSecret: pi.client_secret,
        paymentIntentId: pi.id,
        customerId,
      });
    }

    // ===== QUARTERLY: create subscription (incomplete) and return invoice PI =====
    const priceId = PRICE_ID_MAP[plan];
    if (!priceId) {
      return NextResponse.json({ error: "Missing price mapping" }, { status: 500 });
    }

    const sub = await stripe.subscriptions.create(
      {
        customer: customerId,
        items: [{ price: priceId, quantity: 1 }],
        payment_behavior: "default_incomplete",
        payment_settings: { save_default_payment_method: "on_subscription" },
        expand: ["latest_invoice.payment_intent"],
        metadata: { userId: user.id, plan },
      },
      {
        idempotencyKey: `sub_${user.id}_${customerId}_${plan}_${priceId}`,
      }
    );

    const latestInvoice: any = sub.latest_invoice;
    const pi = latestInvoice?.payment_intent;

    if (!pi?.client_secret) {
      return NextResponse.json({ error: "Subscription created but no payment intent returned." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      kind: "subscription",
      subscriptionId: sub.id,
      clientSecret: pi.client_secret,
      paymentIntentId: pi.id,
      customerId,
    });
  } catch (e: any) {
    console.error("create-subscription error:", e);
    return NextResponse.json({ error: e?.message || "Create subscription failed" }, { status: 500 });
  }
});
