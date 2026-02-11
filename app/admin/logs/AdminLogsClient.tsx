"use client";

import { useEffect, useMemo, useState } from "react";

type LogRow = {
  id: string;
  createdAt: string;
  eventType: string;
  provider: string | null;
  model: string | null;
  ip: string | null;
  userAgent: string | null;
  affectedEntityType: string | null;
  affectedEntityId: string | null;
  conversationId: string | null;
  user: { id: string; email: string } | null;
  admin: { id: string; email: string } | null;
  metadata: any | null;
};

type ApiResp = {
  page: number;
  pageSize: number;
  total: number;
  logs: LogRow[];
};

function fmtDateTime(d: string) {
  try {
    const dt = new Date(d);
    return dt.toISOString().replace("T", " ").slice(0, 19);
  } catch {
    return d;
  }
}

export default function AdminLogsClient() {
  const [q, setQ] = useState("");
  const [eventType, setEventType] = useState("ALL");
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
    if (eventType !== "ALL") params.set("eventType", eventType);
    if (createdFrom) params.set("createdFrom", createdFrom);
    if (createdTo) params.set("createdTo", createdTo);

    try {
      const res = await fetch(`/api/admin/logs?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to load logs.");
        setData(null);
        setLoading(false);
        return;
      }
      setData(json);
      setLoading(false);
    } catch (e) {
      console.error(e);
      setError("Failed to load logs.");
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, eventType, createdFrom, createdTo]);

  function applySearch() {
    setPage(1);
    load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[18px] font-semibold">Logs</h2>
        <p className="text-[12px] text-textSecondary">
          Activity metadata only (no message content).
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
              placeholder="Search by user/admin email..."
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
            <div className="text-[12px] text-textSecondary">Event</div>
            <select
              value={eventType}
              onChange={(e) => {
                setPage(1);
                setEventType(e.target.value);
              }}
              className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
            >
              <option value="ALL">All</option>
              <option value="LOGIN">LOGIN</option>
              <option value="CHAT_MESSAGE_SENT">CHAT_MESSAGE_SENT</option>
              <option value="FILE_UPLOADED">FILE_UPLOADED</option>
              <option value="SUBSCRIPTION_CREATED">SUBSCRIPTION_CREATED</option>
              <option value="SUBSCRIPTION_CANCELED">SUBSCRIPTION_CANCELED</option>
              <option value="ADMIN_ROLE_CHANGED">ADMIN_ROLE_CHANGED</option>
              <option value="ADMIN_USER_BLOCKED">ADMIN_USER_BLOCKED</option>
              <option value="ADMIN_USER_UNBLOCKED">ADMIN_USER_UNBLOCKED</option>
              <option value="MODEL_ENABLED">MODEL_ENABLED</option>
              <option value="MODEL_DISABLED">MODEL_DISABLED</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <div className="text-[12px] text-textSecondary">Date</div>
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
              <th className="px-4 py-2">Time</th>
              <th className="px-4 py-2">Event</th>
              <th className="px-4 py-2">User</th>
              <th className="px-4 py-2">Admin</th>
              <th className="px-4 py-2">Model</th>
              <th className="px-4 py-2">Affected</th>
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
              (data?.logs ?? []).map((l) => (
                <tr key={l.id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="px-4 py-2 text-textSecondary">{fmtDateTime(l.createdAt)}</td>
                  <td className="px-4 py-2 text-textPrimary">{l.eventType}</td>
                  <td className="px-4 py-2 text-textSecondary">{l.user?.email ?? "-"}</td>
                  <td className="px-4 py-2 text-textSecondary">{l.admin?.email ?? "-"}</td>
                  <td className="px-4 py-2 text-textSecondary">
                    {l.provider && l.model ? `${l.provider}/${l.model}` : "-"}
                  </td>
                  <td className="px-4 py-2 text-textSecondary">
                    {l.affectedEntityType ? `${l.affectedEntityType}:${l.affectedEntityId ?? "-"}` : "-"}
                  </td>
                </tr>
              ))}

            {!loading && (data?.logs?.length ?? 0) === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-textSecondary">
                  No logs found.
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
