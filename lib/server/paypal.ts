// lib/server/paypal.ts
// PayPal Subscriptions helpers (REST v1)
// Docs: https://developer.paypal.com/docs/api/subscriptions/v1/
import crypto from "crypto";
import { prisma } from "@/lib/server/db";
import { Plan } from "@prisma/client";

type PayPalEnv = {
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_API_BASE?: string; // https://api-m.paypal.com or https://api-m.sandbox.paypal.com
  PAYPAL_WEBHOOK_ID?: string; // required to verify webhooks
};

function required(name: keyof PayPalEnv): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export function getPayPalBaseUrl() {
  const raw = (process.env.PAYPAL_API_BASE || "https://api-m.sandbox.paypal.com").trim();

  // Common misconfig: people paste the website host instead of the API host.
  // Sandbox:
  //   ❌ https://sandbox.paypal.com
  //   ✅ https://api-m.sandbox.paypal.com
  // Live:
  //   ❌ https://paypal.com  / https://www.paypal.com
  //   ✅ https://api-m.paypal.com
  if (/^https?:\/\/(www\.)?sandbox\.paypal\.com\/?$/i.test(raw)) return "https://api-m.sandbox.paypal.com";
  if (/^https?:\/\/(www\.)?paypal\.com\/?$/i.test(raw)) return "https://api-m.paypal.com";

  return raw;
}

export async function getPayPalAccessToken(): Promise<string> {
  const base = getPayPalBaseUrl();
  const clientId = required("PAYPAL_CLIENT_ID");
  const secret = required("PAYPAL_CLIENT_SECRET");

  const basic = Buffer.from(`${clientId}:${secret}`).toString("base64");

  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({} as any));
  if (!res.ok) throw new Error(data?.error_description || data?.message || "PayPal token failed");
  return data.access_token;
}

export async function paypalFetch<T>(
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T }> {
  const base = getPayPalBaseUrl();
  const token = await getPayPalAccessToken();

  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

async function getCachedPlanId(appPlan: Plan): Promise<string | null> {
  const row = await prisma.billingPlanMap.findUnique({
    where: { provider_appPlan: { provider: "PAYPAL", appPlan } },
    select: { providerPlanId: true },
  });
  return row?.providerPlanId || null;
}

async function upsertCachedPlan(params: {
  appPlan: Plan;
  providerPlanId: string;
  providerProductId?: string | null;
}) {
  await prisma.billingPlanMap.upsert({
    where: { provider_appPlan: { provider: "PAYPAL", appPlan: params.appPlan } },
    create: {
      provider: "PAYPAL",
      appPlan: params.appPlan,
      providerPlanId: params.providerPlanId,
      providerProductId: params.providerProductId || null,
    },
    update: {
      providerPlanId: params.providerPlanId,
      providerProductId: params.providerProductId || null,
    },
  });
}

async function ensurePayPalProductId(): Promise<string> {
  // Try cached product id from any plan row
  const existing = await prisma.billingPlanMap.findFirst({
    where: { provider: "PAYPAL", providerProductId: { not: null } },
    select: { providerProductId: true },
  });
  if (existing?.providerProductId) return existing.providerProductId;

  const { ok, data, status } = await paypalFetch<any>(`/v1/catalogs/products`, {
    method: "POST",
    body: JSON.stringify({
      name: "AI MultiChat",
      description: "AI MultiChat subscription",
      type: "SERVICE",
      category: "SOFTWARE",
    }),
  });

  if (!ok) {
    const msg = (data && (data.message || data.name)) || `PayPal product create failed (${status})`;
    throw new Error(msg);
  }

  const productId = data?.id as string | undefined;
  if (!productId) throw new Error("PayPal product id missing");
  return productId;
}

function paypalMoney(value: string) {
  return { currency_code: "EUR", value };
}

async function createPlanForAppPlan(appPlan: Plan): Promise<{ planId: string; productId: string } > {
  const productId = await ensurePayPalProductId();

  // Mirrors UI copy:
  // - MONTHLY: €0.99 today (setup fee), 7-day trial, then €29.99/month
  // - QUARTERLY: €49.99 every 3 months
  const payload =
    appPlan === "MONTHLY"
      ? {
          product_id: productId,
          name: "AI MultiChat Monthly",
          description: "7-day free trial then monthly billing",
          status: "ACTIVE",
          billing_cycles: [
            {
              frequency: { interval_unit: "DAY", interval_count: 7 },
              tenure_type: "TRIAL",
              sequence: 1,
              total_cycles: 1,
              pricing_scheme: { fixed_price: paypalMoney("0") },
            },
            {
              frequency: { interval_unit: "MONTH", interval_count: 1 },
              tenure_type: "REGULAR",
              sequence: 2,
              total_cycles: 0,
              pricing_scheme: { fixed_price: paypalMoney("29.99") },
            },
          ],
          payment_preferences: {
            auto_bill_outstanding: true,
            setup_fee: paypalMoney("0.99"),
            setup_fee_failure_action: "CANCEL",
            payment_failure_threshold: 1,
          },
          taxes: { percentage: "0", inclusive: false },
        }
      : {
          product_id: productId,
          name: "AI MultiChat Quarterly",
          description: "Billed every 3 months",
          status: "ACTIVE",
          billing_cycles: [
            {
              frequency: { interval_unit: "MONTH", interval_count: 3 },
              tenure_type: "REGULAR",
              sequence: 1,
              total_cycles: 0,
              pricing_scheme: { fixed_price: paypalMoney("49.99") },
            },
          ],
          payment_preferences: {
            auto_bill_outstanding: true,
            setup_fee: paypalMoney("0"),
            setup_fee_failure_action: "CANCEL",
            payment_failure_threshold: 1,
          },
          taxes: { percentage: "0", inclusive: false },
        };

  const { ok, data, status } = await paypalFetch<any>(`/v1/billing/plans`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!ok) {
    const msg = (data && (data.message || data.name)) || `PayPal plan create failed (${status})`;
    throw new Error(msg);
  }
  const planId = data?.id as string | undefined;
  if (!planId) throw new Error("PayPal plan id missing");
  return { planId, productId };
}

export async function ensurePayPalPlanId(plan: "MONTHLY" | "QUARTERLY") {
  // 1) Prefer env values if provided
  const envMonthly = process.env.PAYPAL_PLAN_MONTHLY;
  const envQuarterly = process.env.PAYPAL_PLAN_QUARTERLY;
  if (plan === "MONTHLY" && envMonthly) return envMonthly;
  if (plan === "QUARTERLY" && envQuarterly) return envQuarterly;

  // 2) Try DB cache
  const appPlan: Plan = plan === "MONTHLY" ? "MONTHLY" : "QUARTERLY";
  const cached = await getCachedPlanId(appPlan);
  if (cached) return cached;

  // 3) Create plan on-demand and cache it
  const created = await createPlanForAppPlan(appPlan);
  await upsertCachedPlan({ appPlan, providerPlanId: created.planId, providerProductId: created.productId });
  return created.planId;
}

export async function createPayPalSubscription(params: {
  plan: "MONTHLY" | "QUARTERLY";
  returnUrl: string;
  cancelUrl: string;
  customId: string; // userId
  email?: string;
}) {
  const plan_id = await ensurePayPalPlanId(params.plan);

  // PayPal will return approval link that you must redirect user to
  const payload = {
    plan_id,
    custom_id: params.customId,
    application_context: {
      brand_name: "AI MultiChat",
      locale: "en-US",
      user_action: "SUBSCRIBE_NOW",
      return_url: params.returnUrl,
      cancel_url: params.cancelUrl,
    },
    subscriber: params.email ? { email_address: params.email } : undefined,
  };

  const { ok, data } = await paypalFetch<any>(`/v1/billing/subscriptions`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!ok) {
    const msg = (data && (data.message || data.name)) || "PayPal create subscription failed";
    throw new Error(msg);
  }

  const approval = (data.links || []).find((l: any) => l.rel === "approve")?.href;
  if (!approval) throw new Error("PayPal approval URL missing");

  return {
    id: data.id as string,
    status: data.status as string,
    approvalUrl: approval as string,
    raw: data,
  };
}

export async function cancelPayPalSubscription(subscriptionId: string, reason: string) {
  const { ok, data, status } = await paypalFetch<any>(
    `/v1/billing/subscriptions/${subscriptionId}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    }
  );

  if (!ok) {
    const msg = (data && (data.message || data.name)) || `PayPal cancel failed (${status})`;
    throw new Error(msg);
  }
  return true;
}

// Webhook verification:
// https://developer.paypal.com/docs/api/webhooks/v1/#verify-webhook-signature_post
export async function verifyPayPalWebhookSignature(params: {
  headers: Headers;
  body: any;
}) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) {
    // In local dev it's common to not have a webhook id configured.
    // Enforce it in production.
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing env: PAYPAL_WEBHOOK_ID");
    }
    return true;
  }

  const transmission_id = params.headers.get("paypal-transmission-id");
  const transmission_time = params.headers.get("paypal-transmission-time");
  const cert_url = params.headers.get("paypal-cert-url");
  const auth_algo = params.headers.get("paypal-auth-algo");
  const transmission_sig = params.headers.get("paypal-transmission-sig");

  if (!transmission_id || !transmission_time || !cert_url || !auth_algo || !transmission_sig) {
    throw new Error("Missing PayPal signature headers");
  }

  const { ok, data } = await paypalFetch<any>(`/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    body: JSON.stringify({
      auth_algo,
      cert_url,
      transmission_id,
      transmission_sig,
      transmission_time,
      webhook_id: webhookId,
      webhook_event: params.body,
    }),
  });

  if (!ok) throw new Error("PayPal webhook verification failed");
  if (data?.verification_status !== "SUCCESS") throw new Error("PayPal webhook signature invalid");
  return true;
}
