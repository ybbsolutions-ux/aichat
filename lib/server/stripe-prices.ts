// lib/server/stripe-prices.ts
import { Plan } from "@prisma/client";

export const PRICE_ID_MAP: Record<Plan, string> = {
  [Plan.MONTHLY]: process.env.STRIPE_PRICE_MONTHLY!,
  [Plan.QUARTERLY]: process.env.STRIPE_PRICE_QUARTERLY!,
};

export const TRIAL_FEE_PRICE_ID = process.env.STRIPE_PRICE_TRIAL_FEE || null;
