// app/pricing/pricing-client.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PaymentMethodDialog from "./payment-method-dialog";

type Plan = "MONTHLY" | "QUARTERLY";

type MeResponse = {
    isAuthenticated: boolean;
    user?: {
        id: string;
        email: string;
        role: string;
        isBlocked: boolean;
        preferredLanguage: string;
    };
    subscription: null | {
        id: string;
        plan: Plan;
        status: string;
        currentPeriodEnd: string; // NOTE: your API returns Date; fetch JSON gives ISO string
        cancelAtPeriodEnd: boolean;
    };
    hasPremium: boolean;
    dailyLimit?: number;
    dailyUsed?: number;
    dailyRemaining?: number;
};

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

function fmtDate(iso: string) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

export default function PricingClient() {
    const router = useRouter();
    const sp = useSearchParams();
    const from = sp.get("from") || "/chat";

    const [loading, setLoading] = useState(true);
    const [auth, setAuth] = useState<"loading" | "authed" | "anon">("loading");
    const [me, setMe] = useState<MeResponse | null>(null);

    const [payDialogOpen, setPayDialogOpen] = useState(false);
    const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);

    const [busy, setBusy] = useState<null | "switch" | "cancel" | "resume" | "portal">(null);

    async function load() {
        setLoading(true);
        setAuth("loading");

        try {
            const res = await fetch("/api/me", { method: "GET" });
            const data = (await safeReadJson(res)) as any;

            if (!res.ok || !data || data.__nonJson || data.__badJson) {
                console.error("Bad /api/me response:", { status: res.status, data });
                setAuth("anon");
                setMe(null);
                return;
            }

            if (data.isAuthenticated === false) {
                setAuth("anon");
                setMe(null);
                return;
            }

            setAuth("authed");
            setMe(data as MeResponse);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
    }, []);

    const sub = me?.subscription ?? null;
    const hasSub = !!sub;
    const isAuthed = auth === "authed";
    const cancelScheduled = !!sub?.cancelAtPeriodEnd;

    function openPaymentDialog(plan: Plan) {
        setSelectedPlan(plan);
        setPayDialogOpen(true);
    }

    async function openPortal() {
        try {
            setBusy("portal");
            const { url } = (await postJSON("/api/stripe/portal")) as any;
            window.location.href = url;
        } catch (e: any) {
            alert(e.message || "Portal failed");
        } finally {
            setBusy(null);
        }
    }

    async function cancelAtPeriodEnd() {
        try {
            setBusy("cancel");
            await postJSON("/api/subscription/cancel");
            alert("Cancellation scheduled. You keep access until the current period ends.");
            await load();
        } catch (e: any) {
            alert(e.message || "Cancel failed");
        } finally {
            setBusy(null);
        }
    }

    async function resume() {
        try {
            setBusy("resume");
            await postJSON("/api/subscription/resume");
            alert("Subscription resumed.");
            await load();
        } catch (e: any) {
            alert(e.message || "Resume failed");
        } finally {
            setBusy(null);
        }
    }

    async function switchPlan(target: Plan) {
        if (!isAuthed) return;

        // If user has no subscription, this is a new purchase
        if (!hasSub) {
            openPaymentDialog(target);
            return;
        }

        // If clicking same plan, do nothing
        if (sub!.plan === target) return;

        try {
            setBusy("switch");
            await postJSON("/api/subscription/switch-plan", { plan: target });
            alert("Plan change scheduled. It will take effect on your next billing date.");
            await load();
        } catch (e: any) {
            alert(e.message || "Switch failed");
        } finally {
            setBusy(null);
        }
    }

    // Button labels per plan card
    const planButtons = useMemo(() => {
        if (auth === "loading") {
            return {
                monthly: { text: "Loading…", disabled: true, note: "" },
                quarterly: { text: "Loading…", disabled: true, note: "" },
            };
        }

        if (auth === "anon") {
            return {
                monthly: { text: "Login to subscribe", disabled: true, note: "You must be logged in." },
                quarterly: { text: "Login to subscribe", disabled: true, note: "You must be logged in." },
            };
        }

        // Authed
        if (!hasSub) {
            return {
                monthly: { text: "Choose payment method", disabled: false, note: "" },
                quarterly: { text: "Choose payment method", disabled: false, note: "" },
            };
        }

        // Has subscription -> allow switching (not blocked by hasPremium)
        return {
            monthly:
                sub!.plan === "MONTHLY"
                    ? { text: "Current plan", disabled: true, note: "" }
                    : {
                        text: busy ? "Please wait…" : "Switch to Monthly",
                        disabled: busy !== null,
                        note: "Switch will take effect on your next billing date.",
                    },

            quarterly:
                sub!.plan === "QUARTERLY"
                    ? { text: "Current plan", disabled: true, note: "" }
                    : {
                        text: busy ? "Please wait…" : "Switch to Quarterly",
                        disabled: busy !== null,
                        note: "Switch will take effect on your next billing date.",
                    },
        };
    }, [auth, hasSub, sub, busy]);

    return (
        <div className="min-h-[100dvh] bg-[var(--bg-primary)] text-textPrimary px-4 py-8">
            <div className="mx-auto max-w-3xl">
                <button onClick={() => router.push(from)} className="text-sm text-textSecondary hover:underline">
                    Back
                </button>

                <h1 className="mt-2 text-2xl font-semibold">Plans</h1>
                <p className="mt-2 text-textSecondary">
                    Choose a plan. If you’re already subscribed, you can switch plans (effective next billing date) or cancel anytime.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    <PlanCard
                        title="Free Trial"
                        price="€0.99 today"
                        subtitle="Start a 7-day free trial. After the trial ends, you’ll be billed €29.99/month automatically. Cancel anytime during the trial."
                        buttonText={planButtons.monthly.text}
                        disabled={planButtons.monthly.disabled}
                        note={planButtons.monthly.note}
                        onClick={() => void switchPlan("MONTHLY")}
                    />
                    <PlanCard
                        title="Quarterly"
                        price="€49.99 / 3 months"
                        subtitle="Pay once every 3 months. Save 45%."
                        badge="Save 45%"
                        buttonText={planButtons.quarterly.text}
                        disabled={planButtons.quarterly.disabled}
                        note={planButtons.quarterly.note}
                        onClick={() => void switchPlan("QUARTERLY")}
                    />
                </div>

                <div className="mt-8 rounded-2xl border border-white/10 bg-[var(--bg-secondary)] p-4">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <div className="text-sm text-textSecondary">Your subscription</div>

                            {loading ? (
                                <div className="mt-1 text-sm">Loading…</div>
                            ) : auth === "anon" ? (
                                <div className="mt-1 text-sm">Not logged in</div>
                            ) : hasSub ? (
                                <>
                                    <div className="mt-1 text-sm">
                                        <span className="font-medium">{sub!.plan}</span> ·{" "}
                                        <span className="text-textSecondary">{sub!.status}</span>
                                        {cancelScheduled ? (
                                            <span className="ml-2 rounded bg-white/10 px-2 py-0.5 text-xs text-textSecondary">
                                                cancel scheduled
                                            </span>
                                        ) : null}
                                    </div>

                                    <div className="mt-2 text-xs text-textSecondary">
                                        Current period ends: <span className="text-textPrimary">{fmtDate(sub!.currentPeriodEnd)}</span>
                                    </div>
                                </>
                            ) : (
                                <div className="mt-1 text-sm">No subscription</div>
                            )}
                        </div>

                        <div className="flex flex-col items-end gap-2">
                            <button
                                onClick={openPortal}
                                disabled={!isAuthed || busy !== null}
                                className="rounded-md border border-white/15 px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-60"
                            >
                                {busy === "portal" ? "Opening…" : "Manage billing"}
                            </button>

                            {hasSub && cancelScheduled ? (
                                <button
                                    onClick={resume}
                                    disabled={!isAuthed || busy !== null}
                                    className="rounded-md border border-white/15 px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-60"
                                >
                                    {busy === "resume" ? "Resuming…" : "Resume"}
                                </button>
                            ) : null}

                            <button
                                onClick={cancelAtPeriodEnd}
                                disabled={!isAuthed || !hasSub || cancelScheduled || busy !== null}
                                className="rounded-md bg-red-500/15 px-3 py-2 text-sm text-red-200 hover:bg-red-500/20 disabled:opacity-60"
                            >
                                {busy === "cancel" ? "Canceling…" : "Cancel plan"}
                            </button>
                        </div>
                    </div>

                    <p className="mt-3 text-xs text-textSecondary">
                        Subscription access changes after Stripe webhooks update your database.
                    </p>
                </div>
            </div>

            {payDialogOpen && selectedPlan && (
                <PaymentMethodDialog
                    plan={selectedPlan}
                    onClose={() => setPayDialogOpen(false)}
                    onCompleted={async () => {
                        setPayDialogOpen(false);
                        await load();
                    }}
                />
            )}
        </div>
    );
}

function PlanCard(props: {
    title: string;
    price: string;
    subtitle: string;
    badge?: string;
    buttonText: string;
    disabled: boolean;
    note?: string;
    onClick: () => void;
}) {
    return (
        <div className="rounded-2xl border border-white/10 bg-[var(--bg-secondary)] p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="text-lg font-semibold">{props.title}</div>
                {props.badge ? (
                    <div className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                        {props.badge}
                    </div>
                ) : null}
            </div>
            <div className="mt-1 text-2xl">{props.price}</div>
            <div className="mt-2 text-sm text-textSecondary">{props.subtitle}</div>

            <button
                onClick={props.onClick}
                disabled={props.disabled}
                className="mt-4 w-full rounded-md bg-[var(--blue)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--hover-blue)] disabled:opacity-60"
            >
                {props.buttonText}
            </button>

            {props.note ? <div className="mt-2 text-xs text-textSecondary">{props.note}</div> : null}
        </div>
    );
}
