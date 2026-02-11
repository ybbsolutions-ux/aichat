// lib/server/stripe.ts
import Stripe from "stripe";

let cached: Stripe | null = null;

export function getStripe() {
  if (cached) return cached;

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    // Important: fail at runtime (when endpoint is called), not at build time.
    throw new Error("Missing STRIPE_SECRET_KEY");
  }

  cached = new Stripe(key, {
    apiVersion: "2025-12-15.clover",
  });

  return cached;
}
