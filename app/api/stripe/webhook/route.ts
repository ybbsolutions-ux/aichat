// app/api/stripe/webhook/route.ts
import Stripe from "stripe";
import { getStripe } from "@/lib/server/stripe";
import { prisma } from "@/lib/server/db";
import { sendBillingEmail } from "@/lib/server/billing-email"; // ✅ add below

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DbStatus = "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "UNPAID";

function mapStripeStatusToDb(status: Stripe.Subscription.Status): DbStatus {
  switch (status) {
    case "trialing":
      return "TRIALING";
    case "active":
      return "ACTIVE";
    case "past_due":
      return "PAST_DUE";
    case "unpaid":
      return "UNPAID";
    case "canceled":
      return "CANCELED";
    default:
      return "CANCELED";
  }
}

function getPlanFromPriceId(priceId?: string | null) {
  if (!priceId) return null;
  if (priceId === process.env.STRIPE_PRICE_MONTHLY) return "MONTHLY" as const;
  if (priceId === process.env.STRIPE_PRICE_QUARTERLY) return "QUARTERLY" as const;
  return null;
}

function safeGetPriceId(sub: Stripe.Subscription): string | null {
  const anySub: any = sub as any;
  const modern = anySub?.items?.data?.[0]?.price?.id;
  if (typeof modern === "string") return modern;
  const legacy = anySub?.items?.data?.[0]?.plan?.id;
  if (typeof legacy === "string") return legacy;
  const legacy2 = anySub?.plan?.id;
  if (typeof legacy2 === "string") return legacy2;
  return null;
}

function getPeriodFromSubscription(sub: Stripe.Subscription) {
  const anySub: any = sub as any;
  const it0 = anySub?.items?.data?.[0];
  if (!it0) return null;

  const cps = it0?.current_period_start ?? anySub?.current_period_start;
  const cpe = it0?.current_period_end ?? anySub?.current_period_end;
  if (typeof cps !== "number" || typeof cpe !== "number") return null;

  return {
    currentPeriodStart: new Date(cps * 1000),
    currentPeriodEnd: new Date(cpe * 1000),
  };
}

async function resolveUserIdFromCustomer(customerId: string) {
  // 1) DB mapping
  const existing = await prisma.subscription.findFirst({
    where: {
      OR: [
        { stripeCustomerId: customerId },
        { providerCustomerId: customerId, provider: "STRIPE" },
      ],
    },
    select: { userId: true },
    orderBy: { updatedAt: "desc" },
  });
  if (existing?.userId) return existing.userId;

  // 2) Stripe metadata.userId
  const stripe = getStripe();
  const customer = await stripe.customers.retrieve(customerId);
  if (customer && !("deleted" in customer) && customer.metadata?.userId) {
    return customer.metadata.userId;
  }

  throw new Error(`Cannot resolve userId for stripeCustomerId=${customerId}`);
}

async function upsertSubscriptionFromStripe(sub: Stripe.Subscription) {
  const stripe = getStripe();

  const customerId = typeof sub.customer === "string" ? sub.customer : (sub.customer as any)?.id;
  if (!customerId) throw new Error("Subscription missing customer id");

  const userId = await resolveUserIdFromCustomer(customerId);

  const priceId = safeGetPriceId(sub);
  const plan = getPlanFromPriceId(priceId);
  if (!plan) {
    throw new Error(
      `Unknown Stripe priceId=${priceId} for subscription=${sub.id}. Check STRIPE_PRICE_MONTHLY/STRIPE_PRICE_QUARTERLY.`
    );
  }

  const status = mapStripeStatusToDb(sub.status);
  const period = getPeriodFromSubscription(sub);
  if (!period) throw new Error(`Subscription ${sub.id} missing period fields`);

  const trialEnd =
    typeof (sub as any).trial_end === "number" ? new Date(((sub as any).trial_end as number) * 1000) : null;

  const cancelAtPeriodEnd = (sub as any).cancel_at_period_end ?? false;

  // Preserve pending plan unless plan has actually changed to it
  const existing = await prisma.subscription.findUnique({
    where: { stripeSubscriptionId: sub.id },
    select: { pendingPlan: true, pendingPlanStartAt: true, stripeScheduleId: true },
  });

  const shouldClearPending =
    existing?.pendingPlan && existing.pendingPlan === plan; // plan already applied

  const saved = await prisma.subscription.upsert({
    where: { stripeSubscriptionId: sub.id },
    create: {
      userId,
      plan,
      status,
      provider: "STRIPE",
      providerCustomerId: customerId,
      providerSubscriptionId: sub.id,
      providerPlanId: priceId,
      providerMeta: sub as any,

      stripeCustomerId: customerId,
      stripeSubscriptionId: sub.id,

      currentPeriodStart: period.currentPeriodStart,
      currentPeriodEnd: period.currentPeriodEnd,
      trialEnd,
      cancelAtPeriodEnd,

      pendingPlan: null,
      pendingPlanStartAt: null,
      stripeScheduleId: null,
    },
    update: {
      userId,
      plan,
      status,
      provider: "STRIPE",
      providerCustomerId: customerId,
      providerSubscriptionId: sub.id,
      providerPlanId: priceId,
      providerMeta: sub as any,

      stripeCustomerId: customerId,
      currentPeriodStart: period.currentPeriodStart,
      currentPeriodEnd: period.currentPeriodEnd,
      trialEnd,
      cancelAtPeriodEnd,

      pendingPlan: shouldClearPending ? null : existing?.pendingPlan ?? null,
      pendingPlanStartAt: shouldClearPending ? null : existing?.pendingPlanStartAt ?? null,
      stripeScheduleId: existing?.stripeScheduleId ?? null,
    },
  });

  // Ensure customer has metadata.userId (helps future resolution)
  try {
    const cust = await stripe.customers.retrieve(customerId);
    if (cust && !("deleted" in cust) && !cust.metadata?.userId) {
      await stripe.customers.update(customerId, { metadata: { userId } });
    }
  } catch {
    // ignore
  }

  return saved;
}

function extractSubscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const inv: any = invoice as any;
  if (typeof inv.subscription === "string") return inv.subscription;
  const lines = inv?.lines?.data ?? [];
  for (const line of lines) {
    if (typeof line?.subscription === "string") return line.subscription;
  }
  return null;
}

export async function POST(req: Request) {
  const stripe = getStripe();
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("Missing Stripe-Signature", { status: 400 });

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err: any) {
    return new Response(`Webhook signature verification failed: ${err?.message}`, { status: 400 });
  }

  try {
    // ✅ Idempotency first
    const already = await prisma.billingEvent.findUnique({
      where: { provider_eventId: { provider: "STRIPE", eventId: event.id } },
      select: { id: true },
    });
    if (already) return Response.json({ received: true });

    await prisma.billingEvent.create({
      data: {
        provider: "STRIPE",
        eventId: event.id,
        type: event.type,
        payload: JSON.parse(JSON.stringify(event.data.object)),
      },
    });

    let emailJob: null | (() => Promise<void>) = null;

    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const dbSub = await upsertSubscriptionFromStripe(sub);

        emailJob = async () => {
          // trial start / cancel end / plan applied are all visible from subscription events
          await sendBillingEmail({
            userId: dbSub.userId,
            kind:
              event.type === "customer.subscription.deleted"
                ? "SUB_ENDED"
                : "SUB_UPDATED",
            subscriptionId: dbSub.id,
          });
        };
        break;
      }

      case "invoice.payment_succeeded":
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = extractSubscriptionIdFromInvoice(invoice);
        if (!subscriptionId) break;

        const sub = await stripe.subscriptions.retrieve(subscriptionId);
        const dbSub = await upsertSubscriptionFromStripe(sub);

        emailJob = async () => {
          await sendBillingEmail({
            userId: dbSub.userId,
            kind: "PAYMENT_SUCCEEDED",
            subscriptionId: dbSub.id,
            invoice: {
              id: invoice.id,
              hostedInvoiceUrl: (invoice as any).hosted_invoice_url ?? null,
              amountPaid: (invoice as any).amount_paid ?? null,
              currency: (invoice as any).currency ?? null,
            },
          });
        };
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = extractSubscriptionIdFromInvoice(invoice);
        if (!subscriptionId) break;

        const sub = await stripe.subscriptions.retrieve(subscriptionId);
        const dbSub = await upsertSubscriptionFromStripe(sub);

        emailJob = async () => {
          await sendBillingEmail({
            userId: dbSub.userId,
            kind: "PAYMENT_FAILED",
            subscriptionId: dbSub.id,
            invoice: {
              id: invoice.id,
              hostedInvoiceUrl: (invoice as any).hosted_invoice_url ?? null,
              amountPaid: (invoice as any).amount_due ?? null,
              currency: (invoice as any).currency ?? null,
            },
          });
        };
        break;
      }

      default:
        break;
    }

    // ✅ run email AFTER DB writes (best-effort)
    if (emailJob) {
      try {
        await emailJob();
      } catch (e) {
        console.error("billing email failed:", e);
      }
    }

    return Response.json({ received: true });
  } catch (err: any) {
    console.error("Stripe webhook handler error:", err);
    return new Response("Webhook handler failed", { status: 500 });
  }
}
