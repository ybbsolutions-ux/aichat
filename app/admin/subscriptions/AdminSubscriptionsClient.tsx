"use client";

import { useEffect, useMemo, useState } from "react";

type Plan = "MONTHLY" | "QUARTERLY";
type SubscriptionStatus = "NONE" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED";

type Row = {
  id: string;
  plan: Plan;
  status: SubscriptionStatus;
  startDate: string | null;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  canceledAt: string | null;
  endedAt: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  createdAt: string;
  user: { id: string; email: string };
};

type ApiResp = {
  page: number;
  pageSize: number;
  total: number;
  subscriptions: Row[];
};

function fmtDate(d: string | null | undefined) {
  if (!d) return "-";
  try {
    return new Date(d).toISOString().slice(0, 10);
  } catch {
    return "-";
  }
}

function stripeDashboardPrefix() {
  // Set STRIPE_DASHBOARD_MODE="test" in env if you want /test links locally.
  // Live mode is just https://dashboard.stripe.com/...
  const mode = process.env.NEXT_PUBLIC_STRIPE_DASHBOARD_MODE; // "test" | "live" | undefined
  return mode === "test" ? "/test" : "";
}

function stripeSubUrl(subId: string) {
  return `https://dashboard.stripe.com${stripeDashboardPrefix()}/subscriptions/${subId}`;
}
function stripeCusUrl(cusId: string) {
  return `https://dashboard.stripe.com${stripeDashboardPrefix()}/customers/${cusId}`;
}

export default function AdminSubscriptionsClient() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<SubscriptionStatus | "ALL">("ALL");
  const [plan, setPlan] = useState<Plan | "ALL">("ALL");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ApiResp | null>(null);

  const totalPages = useMemo(() => {
    const total = data?.total ?? 0;
    return Math.max(1, Math.ceil(total / pageSize));
  }, [data, pageSize]);

  async function load() {
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    if (q.trim()) params.set("q", q.trim());
    if (status !== "ALL") params.set("status", status);
    if (plan !== "ALL") params.set("plan", plan);
    if (createdFrom) params.set("createdFrom", createdFrom);
    if (createdTo) params.set("createdTo", createdTo);

    try {
      const res = await fetch(`/api/admin/subscriptions?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to load subscriptions.");
        setData(null);
        setLoading(false);
        return;
      }
      setData(json);
      setLoading(false);
    } catch (e) {
      console.error(e);
      setError("Failed to load subscriptions.");
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, status, plan, createdFrom, createdTo]);

  function applySearch() {
    setPage(1);
    load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[18px] font-semibold">Subscriptions</h2>
        <p className="text-[12px] text-textSecondary">
          Read-only. Changes must be done in Stripe; your backend updates via webhooks.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applySearch()}
              placeholder="Search by user email..."
              className="w-full rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
            />
            <button
              onClick={applySearch}
              className="rounded-lg border border-white/10 bg-[#00a3ff] hover:bg-[#17b2ff] px-3 py-2 text-[13px] text-textPrimary"
            >
              Search
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-[12px] text-textSecondary">Status</div>
            <select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value as any);
              }}
              className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
            >
              <option value="ALL">All</option>
              <option value="TRIALING">TRIALING</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="PAST_DUE">PAST_DUE</option>
              <option value="CANCELED">CANCELED</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="NONE">NONE</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-[12px] text-textSecondary">Plan</div>
            <select
              value={plan}
              onChange={(e) => {
                setPage(1);
                setPlan(e.target.value as any);
              }}
              className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
            >
              <option value="ALL">All</option>
              <option value="MONTHLY">MONTHLY</option>
              <option value="QUARTERLY">QUARTERLY</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <div className="text-[12px] text-textSecondary">Created</div>
            <input
              type="date"
              value={createdFrom}
              onChange={(e) => {
                setPage(1);
                setCreatedFrom(e.target.value);
              }}
              className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
            />
            <span className="text-[12px] text-textSecondary">to</span>
            <input
              type="date"
              value={createdTo}
              onChange={(e) => {
                setPage(1);
                setCreatedTo(e.target.value);
              }}
              className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-[13px] text-red-200">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/5">
        <table className="min-w-full text-left text-[13px]">
          <thead className="bg-white/5 text-textSecondary">
            <tr>
              <th className="px-4 py-2">User</th>
              <th className="px-4 py-2">Plan</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Start</th>
              <th className="px-4 py-2">Next/End</th>
              <th className="px-4 py-2">Stripe</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-textSecondary">
                  Loading...
                </td>
              </tr>
            )}

            {!loading &&
              (data?.subscriptions ?? []).map((s) => (
                <tr key={s.id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="px-4 py-2 text-textPrimary">{s.user.email}</td>
                  <td className="px-4 py-2 text-textSecondary">{s.plan}</td>
                  <td className="px-4 py-2 text-textSecondary">{s.status}</td>
                  <td className="px-4 py-2 text-textSecondary">{fmtDate(s.startDate)}</td>
                  <td className="px-4 py-2 text-textSecondary">
                    {fmtDate(s.currentPeriodEnd ?? s.endedAt ?? s.canceledAt)}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-col gap-1">
                      {s.stripeSubscriptionId ? (
                        <a
                          href={stripeSubUrl(s.stripeSubscriptionId)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[12px] text-[var(--blue)] hover:underline"
                        >
                          Open subscription
                        </a>
                      ) : (
                        <span className="text-[12px] text-textSecondary">-</span>
                      )}
                      {s.stripeCustomerId ? (
                        <a
                          href={stripeCusUrl(s.stripeCustomerId)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[12px] text-[var(--blue)] hover:underline"
                        >
                          Open customer
                        </a>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}

            {!loading && (data?.subscriptions?.length ?? 0) === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-textSecondary">
                  No subscriptions found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-[12px] text-textSecondary">
        <div>
          {data ? (
            <>
              Showing{" "}
              <span className="text-textPrimary">{(data.page - 1) * data.pageSize + 1}</span>{" "}
              to{" "}
              <span className="text-textPrimary">{Math.min(data.page * data.pageSize, data.total)}</span>{" "}
              of <span className="text-textPrimary">{data.total}</span>
            </>
          ) : (
            "—"
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            className="rounded-md border border-white/10 bg-white/10 px-2 py-1 hover:bg-white/15 disabled:opacity-50"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={loading || page <= 1}
          >
            Prev
          </button>

          <span>
            Page <span className="text-textPrimary">{page}</span> /{" "}
            <span className="text-textPrimary">{totalPages}</span>
          </span>

          <button
            className="rounded-md border border-white/10 bg-white/10 px-2 py-1 hover:bg-white/15 disabled:opacity-50"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={loading || page >= totalPages}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
