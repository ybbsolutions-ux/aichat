"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { loadStripe, type Stripe, type CanMakePaymentResult } from "@stripe/stripe-js";
import {
  Elements,
  ExpressCheckoutElement,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";

type Plan = "MONTHLY" | "QUARTERLY";
type Method = "paypal" | "googlePay" | "applePay" | "card";

async function safeReadJson(res: Response) {
  const text = await res.text().catch(() => "");
  if (!text) return null;

  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("application/json")) return { __nonJson: true, text };

  try {
    return JSON.parse(text);
  } catch {
    return { __badJson: true, text };
  }
}

async function postJSON(url: string, body?: any) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await safeReadJson(res);

  if (!res.ok) {
    const msg =
      (data as any)?.error ||
      (data as any)?.message ||
      (data as any)?.text ||
      `${res.status} ${res.statusText}`;
    throw new Error(msg);
  }
  return data;
}

async function getStripePublishableKey(): Promise<string> {
  const res = await fetch("/api/stripe/config", { method: "GET" });
  const data = await safeReadJson(res);

  if (!res.ok) {
    const msg =
      (data as any)?.error ||
      (data as any)?.message ||
      (data as any)?.text ||
      `${res.status} ${res.statusText}`;
    throw new Error(msg);
  }

  const key = (data as any)?.publishableKey;
  if (!key || typeof key !== "string") {
    throw new Error("Stripe publishable key missing/invalid from /api/stripe/config");
  }
  return key;
}

function formatEUR(amount: number) {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(amount);
}

function getChargeNow(plan: Plan) {
  if (plan === "MONTHLY") return 0.99;
  return 49.99;
}

function getPlanLabel(plan: Plan) {
  return plan === "MONTHLY" ? "Free Trial" : "Quarterly";
}

function getChargeSummary(plan: Plan) {
  if (plan === "MONTHLY") {
    return {
      title: "Today you pay",
      amount: formatEUR(0.99),
      detail:
        "You’ll get a 7-day free trial. After the trial ends, you’ll be billed €29.99/month automatically unless you cancel.",
    };
  }
  return {
    title: "Today you pay",
    amount: formatEUR(49.99),
    detail: "Billed every 3 months. Save 45% compared to monthly.",
  };
}

type StripeInit =
  | {
      ok: true;
      kind: "payment_intent";
      clientSecret: string;
      paymentIntentId: string;
      customerId?: string;
    }
  | {
      ok: true;
      kind: "subscription";
      clientSecret: string;
      paymentIntentId: string;
      subscriptionId: string;
      customerId?: string;
    };

export default function PaymentMethodDialog(props: {
  plan: Plan;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const [method, setMethod] = useState<Method | null>(null);

  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [loadingInit, setLoadingInit] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [init, setInit] = useState<StripeInit | null>(null);

  const [stripePromise, setStripePromise] = useState<Promise<Stripe | null> | null>(null);
  const [stripeReady, setStripeReady] = useState(false);

  const [wallet, setWallet] = useState<{
    googlePay: { ok: boolean; reason?: string };
    applePay: { ok: boolean; reason?: string };
  }>({
    googlePay: { ok: false, reason: "Checking availability…" },
    applePay: { ok: false, reason: "Checking availability…" },
  });

  // 1) Load publishable key from server and initialize Stripe in client
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setStripeReady(false);
        const key = await getStripePublishableKey();

        const p = loadStripe(key); // Promise<Stripe|null>
        if (!alive) return;

        setStripePromise(p);

        const s = await p;
        if (!alive) return;

        setStripeReady(!!s);
      } catch (e: any) {
        if (!alive) return;
        setStripePromise(null);
        setStripeReady(false);
        setErr(e?.message || "Failed to initialize Stripe");
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // 2) Initialize payment intent/subscription (server returns clientSecret)
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        setErr(null);
        setLoadingInit(true);

        const data = (await postJSON("/api/stripe/create-subscription", {
          plan: props.plan,
        })) as any;

        if (!mounted) return;

        setInit(data);
        setClientSecret(data.clientSecret);
      } catch (e: any) {
        if (!mounted) return;
        setInit(null);
        setClientSecret(null);
        setErr(e?.message || "Failed to initialize payment");
      } finally {
        if (mounted) setLoadingInit(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [props.plan]);

  // 3) Wallet availability check (requires Stripe instance)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (!stripePromise) {
          if (!alive) return;
          setWallet({
            googlePay: { ok: false, reason: "Stripe is not ready." },
            applePay: { ok: false, reason: "Stripe is not ready." },
          });
          return;
        }

        const stripe = await stripePromise;
        if (!stripe) {
          if (!alive) return;
          setWallet({
            googlePay: { ok: false, reason: "Stripe is not ready." },
            applePay: { ok: false, reason: "Stripe is not ready." },
          });
          return;
        }

        const pr = stripe.paymentRequest({
          country: "IE",
          currency: "eur",
          total: {
            label: props.plan === "MONTHLY" ? "Trial activation" : "Quarterly subscription",
            amount: Math.round(getChargeNow(props.plan) * 100),
          },
          requestPayerName: true,
          requestPayerEmail: true,
        });

        const result: CanMakePaymentResult | null = await pr.canMakePayment();
        if (!alive) return;

        const googleOk = !!(result && (result as any).googlePay);
        const appleOk = !!(result && (result as any).applePay);

        setWallet({
          googlePay: googleOk
            ? { ok: true }
            : {
                ok: false,
                reason:
                  "Google Pay is unavailable on this device/browser or your wallet isn’t set up (eligible card + supported country + HTTPS).",
              },
          applePay: appleOk
            ? { ok: true }
            : {
                ok: false,
                reason:
                  "Apple Pay is unavailable on this device/browser (Apple Pay requires Safari on Apple devices and a set up wallet + HTTPS).",
              },
        });
      } catch {
        if (!alive) return;
        setWallet({
          googlePay: { ok: false, reason: "Google Pay availability could not be verified." },
          applePay: { ok: false, reason: "Apple Pay availability could not be verified." },
        });
      }
    })();

    return () => {
      alive = false;
    };
  }, [props.plan, stripePromise]);

  const elementsOptions = useMemo(() => {
    if (!clientSecret) return undefined;
    return {
      clientSecret,
      appearance: { theme: "night" as const },
    };
  }, [clientSecret]);

  async function startPayPal() {
    try {
      setErr(null);
      const data = (await postJSON("/api/paypal/create-subscription", { plan: props.plan })) as any;
      const url = data?.url || data?.approvalUrl;
      if (!url) throw new Error("PayPal did not return an approval URL.");
      window.location.href = url;
    } catch (e: any) {
      setErr(e?.message || "PayPal initialization failed");
    }
  }

  const charge = getChargeSummary(props.plan);

  const canUseStripeUI = !!stripePromise && stripeReady && !!clientSecret && !!elementsOptions;

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 px-4 py-6">
      <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#121212] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div>
            <div className="text-sm text-white/70">Choose a payment method</div>
            <div className="mt-1 text-xl font-semibold text-white">{getPlanLabel(props.plan)}</div>
            <div className="mt-1 text-sm text-white/60">
              {props.plan === "MONTHLY"
                ? "€0.99 today · 7-day trial · then €29.99/month"
                : "€49.99 today · billed every 3 months · save 45%"}
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <button
              onClick={props.onClose}
              className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5"
            >
              Close
            </button>
          </div>
        </div>

        <div className="max-h-[78vh] overflow-y-auto px-6 py-5">
          <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70">
            {charge.detail}
          </div>

          {err && (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
              {err}
            </div>
          )}

          {!method ? (
            <div className="space-y-3">
              <PayButton
                brand="paypal"
                title="PayPal"
                subtitle="Pay with your PayPal account"
                icon={<PayPalBrandIcon />}
                onClick={startPayPal}
                disabled={true}
              />

              <PayButton
                brand="google"
                title="Google Pay"
                subtitle="Pay with your Google wallet"
                icon={<GoogleBrandIcon />}
                onClick={() => setMethod("googlePay")}
                disabled={!wallet.googlePay.ok || loadingInit || !canUseStripeUI}
                tooltip={
                  !wallet.googlePay.ok
                    ? wallet.googlePay.reason
                    : loadingInit || !canUseStripeUI
                      ? "Preparing payment…"
                      : undefined
                }
              />

              <PayButton
                brand="apple"
                title="Apple Pay"
                subtitle="Pay with Apple Pay"
                icon={<AppleBrandIcon />}
                onClick={() => setMethod("applePay")}
                disabled={!wallet.applePay.ok || loadingInit || !canUseStripeUI}
                tooltip={
                  !wallet.applePay.ok
                    ? wallet.applePay.reason
                    : loadingInit || !canUseStripeUI
                      ? "Preparing payment…"
                      : undefined
                }
              />

              <PayButton
                brand="card"
                title="Credit or Debit Card"
                subtitle="Enter your card details"
                icon={<CardBrandIcon />}
                onClick={() => setMethod("card")}
                disabled={loadingInit || !canUseStripeUI}
                tooltip={loadingInit || !canUseStripeUI ? "Preparing payment…" : undefined}
              />

              <div className="pt-2 text-xs text-white/60">
                Tips: Wallet buttons require HTTPS and a configured wallet with an eligible card. If a wallet is unavailable, use “Credit
                or Debit Card”.
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="text-sm text-white/70">
                  Selected:{" "}
                  <span className="font-medium text-white">
                    {method === "googlePay"
                      ? "Google Pay"
                      : method === "applePay"
                        ? "Apple Pay"
                        : method === "card"
                          ? "Credit / Debit Card"
                          : "PayPal"}
                  </span>
                </div>

                <button
                  onClick={() => setMethod(null)}
                  className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5"
                >
                  Back
                </button>
              </div>

              {method === "paypal" ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-sm text-white/70">Redirecting to PayPal…</div>
                </div>
              ) : !canUseStripeUI ? (
                <div className="text-sm text-white/80">Preparing payment…</div>
              ) : (
                <Elements stripe={stripePromise!} options={elementsOptions!}>
                  <StripePanel
                    plan={props.plan}
                    method={method}
                    clientSecret={clientSecret!}
                    init={init}
                    onCompleted={props.onCompleted}
                    onError={(m) => setErr(m)}
                  />
                </Elements>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PayButton(props: {
  brand: "paypal" | "google" | "apple" | "card";
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tooltip?: string;
}) {
  const base =
    "relative w-full rounded-xl border px-4 py-4 transition disabled:opacity-50 disabled:cursor-not-allowed";
  const inner = "flex w-full flex-row items-center justify-center gap-4 text-center";

  const stylesByBrand: Record<string, string> = {
    paypal: "border-white/10 bg-yellow-500 hover:bg-yellow-500/80 text-black",
    google: "border-white/10 bg-gray-800 hover:bg-gray-700 text-white",
    apple: "border-white/10 bg-gray-800 hover:bg-gray-700 text-white",
    card: "border-blue/10 bg-blue-500 hover:bg-blue-500/80 text-white",
  };

  return (
    <div className="group relative">
      <button
        onClick={props.onClick}
        disabled={props.disabled}
        className={`${base} ${stylesByBrand[props.brand]}`}
      >
        <div className={inner}>
          <div className="flex h-11 w-11 items-center justify-center">{props.icon}</div>
          <div className="text-base font-semibold">{props.title}</div>
        </div>
      </button>

      {props.disabled && props.tooltip ? (
        <div className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 w-[min(420px,90vw)] -translate-x-1/2 opacity-0 transition group-hover:opacity-100">
          <div className="rounded-xl border border-white/10 bg-black/90 p-3 text-xs text-white/80 shadow-xl">
            {props.tooltip}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StripePanel(props: {
  plan: Plan;
  method: Method;
  clientSecret: string;
  init: { kind: "payment_intent" | "subscription"; paymentIntentId?: string; subscriptionId?: string } | null;
  onCompleted: () => void;
  onError: (msg: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  const lockRef = useRef(false);

  const expressOptions =
    props.method === "googlePay"
      ? { paymentMethods: { googlePay: "always", applePay: "never", link: "never" } }
      : props.method === "applePay"
        ? { paymentMethods: { applePay: "always", googlePay: "never", link: "never" } }
        : null;

  async function finalizeIfNeeded(paymentIntentId: string) {
    if (props.plan === "MONTHLY") {
      await postJSON("/api/stripe/finalize-trial", { paymentIntentId });
    }
    props.onCompleted();
  }

  async function handlePay() {
    if (!stripe || !elements) return;
    if (lockRef.current) return;

    lockRef.current = true;
    setBusy(true);

    try {
      const pre = await stripe.retrievePaymentIntent(props.clientSecret);
      const prePi = pre?.paymentIntent;

      if (prePi?.status === "succeeded") {
        const id = props.init?.paymentIntentId || prePi.id;
        await finalizeIfNeeded(id);
        return;
      }

      const { error: submitErr } = await elements.submit();
      if (submitErr) throw new Error(submitErr.message);

      const { error: confirmErr } = await stripe.confirmPayment({
        elements,
        clientSecret: props.clientSecret,
        confirmParams: { return_url: window.location.href },
        redirect: "if_required",
      });

      if (confirmErr) {
        const msg = confirmErr.message || "Payment failed";
        if (!msg.toLowerCase().includes("already succeeded")) {
          throw new Error(msg);
        }
      }

      const retrieved = await stripe.retrievePaymentIntent(props.clientSecret);
      const pi = retrieved?.paymentIntent;

      if (!pi) throw new Error("Payment could not be verified.");
      if (pi.status !== "succeeded") {
        throw new Error(`Payment not completed (${pi.status}).`);
      }

      const paymentIntentId = props.init?.paymentIntentId || pi.id;
      await finalizeIfNeeded(paymentIntentId);
    } catch (e: any) {
      props.onError(e?.message || "Payment failed");
    } finally {
      setBusy(false);
      lockRef.current = false;
    }
  }

  if (props.method === "googlePay" || props.method === "applePay") {
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="text-sm text-white/70">
          {props.method === "googlePay"
            ? "You selected Google Pay. Confirm using your Google wallet."
            : "You selected Apple Pay. Confirm using Apple Pay."}
        </div>

        <div className="mt-4">
          <ExpressCheckoutElement
            options={expressOptions as any}
            onConfirm={() => {
              void handlePay();
            }}
          />
        </div>

        <div className="mt-3 rounded-lg border border-white/10 bg-black/30 p-3 text-xs text-white/70">
          If no wallet button appears, your device/browser may not support it or it isn’t set up.
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="text-sm font-semibold text-white">Card Details</div>
      <div className="mt-1 text-xs text-white/60">Enter your credit/debit card information below.</div>

      <div className="mt-4">
        <PaymentElement />
      </div>

      <div className="mt-4">
        <button
          onClick={() => void handlePay()}
          disabled={busy || !stripe || !elements}
          className="w-full rounded-lg bg-[var(--blue)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--hover-blue)] disabled:opacity-60"
        >
          {busy ? "Processing…" : "Pay now"}
        </button>
      </div>
    </div>
  );
}

/* =========================
   Brand Icons
   ========================= */

function PayPalBrandIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="10" width="34" height="44" rx="10" fill="#003087" />
      <rect x="22" y="16" width="34" height="44" rx="10" fill="#009CDE" opacity="0.95" />
      <path
        d="M30 25h8c6 0 10 3 10 9s-4 9-10 9h-2l-2 9h-7l3-27z"
        fill="white"
        opacity="0.92"
      />
    </svg>
  );
}

function GoogleBrandIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        d="M55.5 32.7c0-1.5-.1-2.6-.4-3.9H32v7.4h13.2c-.5 2.5-2.2 6.3-6 8.8l-.1.5 7.3 5.6.5.1c4.9-4.5 7.6-11.1 7.6-18.5z"
        fill="#4285F4"
      />
      <path
        d="M32 56c6.6 0 12.1-2.2 16.2-5.9l-7.7-6c-2.1 1.4-4.8 2.4-8.5 2.4-6.5 0-12-4.4-13.9-10.4l-.5.1-7.9 6.1-.2.5C12.6 50.4 21.6 56 32 56z"
        fill="#34A853"
      />
      <path
        d="M18.1 36.1c-.5-1.4-.8-2.9-.8-4.4s.3-3 .8-4.4l0-.5-8.1-6.2-.5.2C8.9 23.7 8 27.7 8 31.7c0 4 .9 8 2.6 11.4l7.5-6.9z"
        fill="#FBBC05"
      />
      <path
        d="M32 17c3.6 0 6.1 1.6 7.5 2.9l5.5-5.4C42.9 11.6 38.5 9 32 9 21.6 9 12.6 14.6 10.5 22.8l7.6 5.8C20 21.4 25.5 17 32 17z"
        fill="#EA4335"
      />
    </svg>
  );
}

function AppleBrandIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="10" y="10" width="44" height="44" rx="14" fill="#111827" />
      <path
        d="M37.8 21.7c-1 .1-2.2.7-3 1.6-.7.8-1.3 2-1.1 3.2 1.1.1 2.2-.6 2.9-1.5.7-.8 1.3-2 1.2-3.3z"
        fill="#FFFFFF"
        opacity="0.95"
      />
      <path
        d="M41.9 33.6c0 4.3 3.8 5.8 3.8 5.8s-2.8 7.8-6.8 7.8c-1.8 0-3.2-1.2-4.9-1.2-1.7 0-3.3 1.2-5 1.2-3.6 0-7.4-7-7.4-12.7 0-5.1 3-7.9 6-7.9 1.8 0 3.4 1.3 4.6 1.3 1.1 0 3-1.4 5.2-1.4.9 0 3.4.1 5.1 2.7-.1.1-3.1 1.7-3.1 4.4z"
        fill="#FFFFFF"
        opacity="0.95"
      />
    </svg>
  );
}

function CardBrandIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="10" y="14" width="44" height="36" rx="10" fill="#ffffff" opacity="0.15" />
      <rect x="12" y="18" width="40" height="28" rx="8" stroke="#ffffff" strokeWidth="2" />
      <rect x="12" y="24" width="40" height="6" fill="#ffffff" opacity="0.5" />
      <rect x="18" y="36" width="16" height="4" rx="2" fill="#ffffff" opacity="0.9" />
    </svg>
  );
}
