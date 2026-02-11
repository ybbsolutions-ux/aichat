// app/api/paypal/webhook/route.ts
import { prisma } from "@/lib/server/db";
import { verifyPayPalWebhookSignature } from "@/lib/server/paypal";
import { Plan, SubscriptionStatus } from "@prisma/client";

export const runtime = "nodejs";

function mapPayPalStatusToDb(status: string | undefined | null): SubscriptionStatus {
  switch ((status || "").toUpperCase()) {
    case "ACTIVE":
      return "ACTIVE";
    case "APPROVAL_PENDING":
    case "APPROVED":
      return "TRIALING"; // treat as pre-active
    case "SUSPENDED":
      return "PAST_DUE";
    case "CANCELLED":
    case "CANCELED":
    case "EXPIRED":
      return "CANCELED";
    default:
      return "CANCELED";
  }
}

async function planFromPayPalPlanIdTx(tx: any, planId: string | undefined | null): Promise<Plan | null> {
  if (!planId) return null;

  // 1) DB mapping (authoritative if you auto-created plans)
  const row = await tx.billingPlanMap.findFirst({
    where: { provider: "PAYPAL", providerPlanId: planId },
    select: { appPlan: true },
  });
  if (row?.appPlan) return row.appPlan;

  // 2) Env fallback (legacy)
  if (planId === process.env.PAYPAL_PLAN_MONTHLY) return "MONTHLY";
  if (planId === process.env.PAYPAL_PLAN_QUARTERLY) return "QUARTERLY";

  return null;
}

function parseDate(v: any): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

export async function POST(req: Request) {
  const raw = await req.text();
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  // Verify signature (recommended for production)
  try {
    await verifyPayPalWebhookSignature({ headers: req.headers, body: event });
  } catch (e: any) {
    console.error("PayPal webhook verify failed:", e?.message || e);
    return new Response("Invalid signature", { status: 400 });
  }

  const eventId = event?.id;
  const eventType = event?.event_type;

  if (!eventId || !eventType) return new Response("Missing event id/type", { status: 400 });

  try {
    await prisma.$transaction(async (tx) => {
      // Idempotency across providers
      const exists = await tx.billingEvent.findUnique({
        where: { provider_eventId: { provider: "PAYPAL", eventId } },
        select: { id: true },
      });
      if (exists) return;

      await tx.billingEvent.create({
        data: {
          provider: "PAYPAL",
          eventId,
          type: eventType,
          payload: event,
        },
      });

      const resource = event?.resource || {};
      const subscriptionId = resource?.id || resource?.billing_agreement_id || null;

      // Many PayPal subscription webhook events include subscription in `resource`
      if (!subscriptionId) return;

      const planId = resource?.plan_id || resource?.plan?.id || null;
      const plan = (await planFromPayPalPlanIdTx(tx, planId)) || "MONTHLY";

      const status = mapPayPalStatusToDb(resource?.status);

      const start = parseDate(resource?.start_time) || new Date();
      // next_billing_time is the end of current period (best available)
      const next = parseDate(resource?.billing_info?.next_billing_time) || new Date(start.getTime() + 30 * 24 * 3600 * 1000);

      const trialEnd = null; // PayPal trials are configured in the plan; you can parse if you expose it
      const cancelAtPeriodEnd = status === "CANCELED";

      // Resolve userId from custom_id set during create-subscription
      const userId = (resource?.custom_id || resource?.custom || null) as string | null;
      if (!userId) {
        // If missing, store the event anyway but skip subscription upsert
        console.warn("PayPal webhook missing custom_id/userId for subscription:", subscriptionId);
        return;
      }

      const existing = await tx.subscription.findFirst({
        where: { provider: "PAYPAL", providerSubscriptionId: subscriptionId },
        select: { id: true },
      });

      const dbSub = existing
        ? await tx.subscription.update({
            where: { id: existing.id },
            data: {
              plan,
              status,
              providerCustomerId: resource?.subscriber?.payer_id || null,
              providerPlanId: planId,
              providerMeta: resource,
              currentPeriodStart: start,
              currentPeriodEnd: next,
              cancelAtPeriodEnd,
            },
          })
        : await tx.subscription.create({
            data: {
              userId,
              plan,
              status,
              provider: "PAYPAL",
              providerCustomerId: resource?.subscriber?.payer_id || null,
              providerSubscriptionId: subscriptionId,
              providerPlanId: planId,
              providerMeta: resource,
              currentPeriodStart: start,
              currentPeriodEnd: next,
              trialEnd,
              cancelAtPeriodEnd,
            },
          });

      // Minimal usage logs (optional)
      if (eventType.includes("CANCEL")) {
        await tx.usageLog.create({
          data: {
            userId,
            eventType: "SUBSCRIPTION_CANCELED",
            affectedEntityType: "SUBSCRIPTION",
            affectedEntityId: dbSub.id,
            subscriptionId: dbSub.id,
            metadata: { provider: "PAYPAL", providerSubscriptionId: subscriptionId, status },
          },
        });
      } else if (eventType.includes("ACTIVATED") || eventType.includes("CREATED")) {
        await tx.usageLog.create({
          data: {
            userId,
            eventType: "SUBSCRIPTION_CREATED",
            affectedEntityType: "SUBSCRIPTION",
            affectedEntityId: dbSub.id,
            subscriptionId: dbSub.id,
            metadata: { provider: "PAYPAL", providerSubscriptionId: subscriptionId, status },
          },
        });
      }
    });

    return Response.json({ received: true });
  } catch (e: any) {
    console.error("PayPal webhook error:", e);
    return new Response("Webhook handler failed", { status: 500 });
  }
}
