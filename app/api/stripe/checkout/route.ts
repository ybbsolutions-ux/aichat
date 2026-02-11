// // app/api/stripe/checkout/route.ts
// import { getStripe } from "@/lib/server/stripe";
// import { PRICE_ID_MAP, TRIAL_FEE_PRICE_ID } from "@/lib/server/stripe-prices";
// import { Plan } from "@prisma/client";
// import { getCurrentUser } from "@/lib/server/auth";

// export const runtime = "nodejs";

// function isPlan(value: unknown): value is Plan {
//     return value === Plan.MONTHLY || value === Plan.QUARTERLY;
// }

// async function getOrCreateCustomerId(user: { id: string; email: string }) {
//     const stripe = getStripe();

//     // Best for MVP without schema changes:
//     // find an existing Stripe customer by email; if none create one.
//     const existing = await stripe.customers.list({ email: user.email, limit: 1 });
//     if (existing.data.length > 0) return existing.data[0].id;

//     const created = await stripe.customers.create({
//         email: user.email,
//         metadata: { userId: user.id },
//     });
//     return created.id;
// }

// export async function POST(req: Request) {
//     const stripe = getStripe();

//     const user = await getCurrentUser();
//     if (!user) return new Response("Unauthorized", { status: 401 });

//     const body: unknown = await req.json().catch(() => ({}));
//     const plan = (body as { plan?: unknown }).plan;

//     if (!isPlan(plan)) return new Response("Invalid plan", { status: 400 });

//     const customerId = await getOrCreateCustomerId({ id: user.id, email: user.email });

//     const line_items: { price: string; quantity: number }[] = [
//         { price: PRICE_ID_MAP[plan], quantity: 1 },
//     ];

//     // Monthly plan requires €0.99 activation fee for the trial (per spec)
//     if (plan === Plan.MONTHLY) {
//         if (!TRIAL_FEE_PRICE_ID) {
//             return new Response(
//                 "Missing STRIPE_PRICE_TRIAL_FEE (0.99€ one-time price)",
//                 { status: 500 }
//             );
//         }
//         line_items.unshift({ price: TRIAL_FEE_PRICE_ID, quantity: 1 });
//     }

//     const session = await stripe.checkout.sessions.create({
//         mode: "subscription",
//         customer: customerId,
//         line_items,
//         subscription_data:
//             plan === Plan.MONTHLY
//                 ? { trial_period_days: 7 }
//                 : undefined,

//         // Helpful metadata for debugging/audit (webhook remains source of truth)
//         client_reference_id: user.id,
//         metadata: { userId: user.id, plan },

//         success_url: `${process.env.AUTH_BASE_URL}/billing/success`,
//         cancel_url: `${process.env.AUTH_BASE_URL}/billing/cancel`,
//     });

//     return Response.json({ url: session.url });
// }


// app/api/stripe/checkout/route.ts
import { getStripe } from "@/lib/server/stripe";
import { prisma } from "@/lib/server/db";
import { Plan } from "@prisma/client";
// import { getCurrentUser } from "@/lib/server/auth";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { PRICE_ID_MAP, TRIAL_FEE_PRICE_ID } from "@/lib/server/stripe-prices";

export const runtime = "nodejs";

function isPlan(value: unknown): value is Plan {
    return value === Plan.MONTHLY || value === Plan.QUARTERLY;
}

async function getOrCreateCustomerId(params: { userId: string; email: string }) {
    const stripe = getStripe();
    // 1) Reuse known customerId from DB if exists
    const lastSub = await prisma.subscription.findFirst({
        where: { userId: params.userId },
        orderBy: { createdAt: "desc" },
        select: { stripeCustomerId: true },
    });

    if (lastSub?.stripeCustomerId) return lastSub.stripeCustomerId;

    // 2) Otherwise create a new customer (and rely on metadata for webhook resolution)
    const customer = await stripe.customers.create({
        email: params.email,
        metadata: { userId: params.userId },
    });

    return customer.id;
}

export const POST = withUserAuth(async ({ req, user }) => {
    const stripe = getStripe();

    const body: unknown = await req.json().catch(() => ({}));
    const plan = (body as { plan?: unknown }).plan;

    if (!isPlan(plan)) return new Response("Invalid plan", { status: 400 });

    // Prevent duplicate “active” subscriptions
    const active = await prisma.subscription.findFirst({
        where: {
            userId: user.id,
            status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] },
        },
        select: { id: true },
    });

    if (active) {
        return new Response("You already have an active subscription.", { status: 409 });
    }

    const customerId = await getOrCreateCustomerId({ userId: user.id, email: user.email });

    const line_items: { price: string; quantity: number }[] = [
        { price: PRICE_ID_MAP[plan], quantity: 1 },
    ];

    // Monthly plan requires €0.99 activation fee for the trial
    if (plan === Plan.MONTHLY) {
        if (!TRIAL_FEE_PRICE_ID) {
            return new Response("Missing STRIPE_PRICE_TRIAL_FEE (0.99€ one-time price)", {
                status: 500,
            });
        }
        line_items.unshift({ price: TRIAL_FEE_PRICE_ID, quantity: 1 });
    }

    const appUrl = process.env.AUTH_BASE_URL;
    if (!appUrl || !appUrl.startsWith("http")) {
        return new Response("AUTH_BASE_URL must be an absolute https URL", { status: 500 });
    }

    const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items,

        subscription_data: plan === Plan.MONTHLY ? { trial_period_days: 7 } : undefined,
        payment_method_types: ["card"],
        // metadata is fine for debug, but webhook is truth
        client_reference_id: user.id,
        metadata: { userId: user.id, plan },

        success_url: `${appUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/billing/cancel`,
    });

    return Response.json({ url: session.url });
});
