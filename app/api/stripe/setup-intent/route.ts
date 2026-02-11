// app/api/stripe/setup-intent/route.ts
import { NextResponse } from "next/server";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { POST as CreateSubscriptionPOST } from "../create-subscription/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Backward compatible alias: previously your UI called /api/stripe/setup-intent
// Now it just proxies to /api/stripe/create-subscription (which returns PaymentIntent info).
export const POST = withUserAuth(async ({ req, user }) => {
  // Reuse the logic from create-subscription
  return CreateSubscriptionPOST({ req, user } as any) as any;
});
