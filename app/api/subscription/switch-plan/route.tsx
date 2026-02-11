// app/api/subscription/switch-plan/route.ts
import { NextResponse } from "next/server";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { prisma } from "@/lib/server/db";
import { getStripe } from "@/lib/server/stripe";
import { Plan } from "@prisma/client";
import { sendBillingEmail } from "@/lib/server/billing-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isPlan(v: any): v is Plan {
  return v === Plan.MONTHLY || v === Plan.QUARTERLY;
}

function priceIdFor(plan: Plan) {
  if (plan === Plan.MONTHLY) return process.env.STRIPE_PRICE_MONTHLY!;
  return process.env.STRIPE_PRICE_QUARTERLY!;
}

function getCurrentPriceId(stripeSub: any): string | null {
  const id =
    stripeSub?.items?.data?.[0]?.price?.id ??
    stripeSub?.items?.data?.[0]?.plan?.id ??
    stripeSub?.plan?.id ??
    null;

  return typeof id === "string" ? id : null;
}

/**
 * Stripe schedule phases MUST have at least one phase with start_date when you provide end_date.
 * For your trialing subscription, Stripe may omit current_period_start/end, so we fallback to trial_start/start_date.
 */
function getEffectiveStartUnix(stripeSub: any): number | null {
  const cps =
    typeof stripeSub?.current_period_start === "number"
      ? stripeSub.current_period_start
      : null;
  if (cps) return cps;

  const ts =
    typeof stripeSub?.trial_start === "number" ? stripeSub.trial_start : null;
  if (ts) return ts;

  const sd =
    typeof stripeSub?.start_date === "number" ? stripeSub.start_date : null;
  if (sd) return sd;

  return null;
}

/**
 * This is the moment when the plan change should take effect.
 * - If trialing: use trial_end
 * - Else: use current_period_end
 * - Else fallback: billing_cycle_anchor
 */
function getEffectiveAnchorUnix(stripeSub: any): number | null {
  const te =
    typeof stripeSub?.trial_end === "number" ? stripeSub.trial_end : null;
  if (te) return te;

  const cpe =
    typeof stripeSub?.current_period_end === "number"
      ? stripeSub.current_period_end
      : null;
  if (cpe) return cpe;

  const bca =
    typeof stripeSub?.billing_cycle_anchor === "number"
      ? stripeSub.billing_cycle_anchor
      : null;
  if (bca) return bca;

  return null;
}

/**
 * Stripe requires:
 * - Phase 0: start_date + end_date
 * - Phase 1: start_date
 * Ensure these are strictly increasing.
 */
function assertTimeline(startUnix: number, anchorUnix: number) {
  if (!Number.isFinite(startUnix) || !Number.isFinite(anchorUnix)) {
    throw new Error("Invalid subscription timestamps");
  }
  if (anchorUnix <= startUnix) {
    throw new Error("Invalid subscription timeline (anchor <= start)");
  }
}

export const POST = withUserAuth(async ({ req, user }) => {
  try {
    const body = await req.json().catch(() => ({}));
    const targetPlan = body?.plan;

    if (!isPlan(targetPlan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    // IMPORTANT:
    // Your Prisma error: "Unknown argument provider"
    // That means your Prisma client/schema in DB doesn't currently have `provider`.
    // So do NOT filter by provider here.
    const sub = await prisma.subscription.findFirst({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        userId: true,
        plan: true,
        status: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        cancelAtPeriodEnd: true,
        // If these columns don't exist yet in your DB, remove them from select.
        // pendingPlan: true,
        // pendingPlanStartAt: true,
        // stripeScheduleId: true,
      },
    });

    if (!sub?.stripeSubscriptionId) {
      return NextResponse.json({ error: "No Stripe subscription found" }, { status: 404 });
    }

    // If same plan, no-op
    if (sub.plan === targetPlan) {
      return NextResponse.json({ ok: true, already: true });
    }

    const stripe = getStripe();
    const stripeSub = await stripe.subscriptions.retrieve(sub.stripeSubscriptionId);

    // If cancel scheduled, resume it (better UX)
    if ((stripeSub as any)?.cancel_at_period_end) {
      await stripe.subscriptions.update(stripeSub.id, { cancel_at_period_end: false });
    }

    // Determine timeline
    const currentPriceId = getCurrentPriceId(stripeSub);
    if (!currentPriceId) {
      return NextResponse.json(
        { error: "Cannot resolve current priceId from Stripe subscription" },
        { status: 400 }
      );
    }

    const phase0StartUnix = getEffectiveStartUnix(stripeSub);
    if (!phase0StartUnix) {
      return NextResponse.json(
        { error: "Stripe subscription missing start timestamp" },
        { status: 400 }
      );
    }

    const anchorUnix = getEffectiveAnchorUnix(stripeSub);
    if (!anchorUnix) {
      return NextResponse.json(
        { error: "Stripe subscription missing current/trial period end timestamp" },
        { status: 400 }
      );
    }

    try {
      assertTimeline(phase0StartUnix, anchorUnix);
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || "Invalid schedule timeline" }, { status: 400 });
    }

    // Create or reuse schedule:
    // Prefer existing subscription.schedule (Stripe-side).
    // If missing, create schedule from subscription.
    let scheduleId: string | null =
      typeof (stripeSub as any)?.schedule === "string" ? (stripeSub as any).schedule : null;

    if (!scheduleId) {
      const schedule = await stripe.subscriptionSchedules.create({
        from_subscription: stripeSub.id,
      });
      scheduleId = schedule.id;
    }

    // IMPORTANT: Stripe sometimes rejects setting end_date without an anchor start_date in any phase.
    // So Phase 0 MUST include start_date explicitly.
    const updatedSchedule = await stripe.subscriptionSchedules.update(scheduleId, {
      end_behavior: "release",
      phases: [
        {
          start_date: phase0StartUnix,
          end_date: anchorUnix,
          items: [{ price: currentPriceId, quantity: 1 }],
        },
        {
          start_date: anchorUnix,
          items: [{ price: priceIdFor(targetPlan), quantity: 1 }],
        },
      ],
      metadata: {
        userId: user.id,
        pendingPlan: targetPlan,
      },
    });

    const effectiveAt = new Date(anchorUnix * 1000);

    // If you already added these DB columns (pendingPlan, pendingPlanStartAt, stripeScheduleId) in Prisma+DB:
    // keep this update.
    // If you DID NOT add them yet, comment this update out or remove those fields.
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: false,
        // @ts-ignore - remove if not in schema
        pendingPlan: targetPlan,
        // @ts-ignore - remove if not in schema
        pendingPlanStartAt: effectiveAt,
        // @ts-ignore - remove if not in schema
        stripeScheduleId: updatedSchedule.id,
      } as any,
    });

    // Email notification (optional; keeps your flow consistent)
    try {
      await sendBillingEmail({
        userId: user.id,
        kind: "PLAN_CHANGE_SCHEDULED",
        subscriptionId: sub.id,
        pending: { plan: targetPlan, startsAt: effectiveAt },
      } as any);
    } catch {
      // don't fail the API if email fails
    }

    return NextResponse.json({
      ok: true,
      pendingPlan: targetPlan,
      pendingPlanStartAt: effectiveAt.toISOString(),
      stripeScheduleId: updatedSchedule.id,
    });
  } catch (e: any) {
    console.error("switch-plan error:", e);
    return NextResponse.json({ error: e?.message || "Switch plan failed" }, { status: 500 });
  }
});
