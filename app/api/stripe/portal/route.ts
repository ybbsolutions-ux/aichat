// app/api/stripe/portal/route.ts
import { getStripe } from "@/lib/server/stripe";
// import { getCurrentUser } from "@/lib/server/auth";
import { withUserAuth } from "@/lib/server/auth-wrappers";

export const runtime = "nodejs";

async function getOrCreateCustomerId(user: { id: string; email: string }) {
    const stripe = getStripe();

    const existing = await stripe.customers.list({ email: user.email, limit: 1 });
    if (existing.data.length > 0) return existing.data[0].id;

    const created = await stripe.customers.create({
        email: user.email,
        metadata: { userId: user.id },
    });
    return created.id;
}

export const POST = withUserAuth(async ({ user }) => {
    const stripe = getStripe();

    const customerId = await getOrCreateCustomerId({ id: user.id, email: user.email });

    const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${process.env.AUTH_BASE_URL}/chat`,
    });

    return Response.json({ url: session.url });
});
