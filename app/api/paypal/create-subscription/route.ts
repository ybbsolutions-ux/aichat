// app/api/paypal/create-subscription/route.ts
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { Plan } from "@prisma/client";
import { createPayPalSubscription } from "@/lib/server/paypal";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

function isPlan(v: unknown): v is Plan {
  return v === Plan.MONTHLY || v === Plan.QUARTERLY;
}

export const POST = withUserAuth(async ({ req, user }) => {
  const body: any = await req.json().catch(() => ({}));
  const plan = body?.plan;

  if (!isPlan(plan)) return new Response("Invalid plan", { status: 400 });

  // Prevent duplicate “active” subscriptions (any provider)
  const active = await prisma.subscription.findFirst({
    where: {
      userId: user.id,
      status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] },
    },
    select: { id: true },
  });
  if (active) return new Response("You already have an active subscription.", { status: 409 });

  const appUrl = process.env.AUTH_BASE_URL;
  if (!appUrl || !appUrl.startsWith("http")) {
    return new Response("AUTH_BASE_URL must be an absolute https URL", { status: 500 });
  }

  const created = await createPayPalSubscription({
    plan,
    returnUrl: `${appUrl}/billing/success?provider=paypal`,
    cancelUrl: `${appUrl}/billing/cancel?provider=paypal`,
    customId: user.id,
    email: user.email,
  });

  // We intentionally do NOT create/mark active in DB here — PayPal webhook is source of truth.
  return Response.json({ url: created.approvalUrl, id: created.id });
});
