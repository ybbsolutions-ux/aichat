"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Role = "USER" | "ADMIN";

type UserDetailsResponse = {
  user: {
    id: string;
    email: string;
    name: string | null;
    role: Role;
    isBlocked: boolean;
    preferredLanguage: string;
    createdAt: string;
    lastLoginAt: string | null;
    lastSeenAt: string | null;
  };
  stats: {
    convCount: number;
    msgCount: number;
    topModels: Array<{
      provider: string | null;
      model: string | null;
      _count: { _all: number };
    }>;
  };
};

function fmtDate(d: string | null | undefined) {
  if (!d) return "-";
  try {
    return new Date(d).toISOString().slice(0, 10);
  } catch {
    return "-";
  }
}

export default function AdminUserDetailsClient({ userId }: { userId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<null | "role" | "block">(null);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<UserDetailsResponse | null>(null);

  const user = data?.user;

  const topModels = useMemo(() => data?.stats.topModels ?? [], [data]);

  async function load() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to load user.");
        setData(null);
        setLoading(false);
        return;
      }
      setData(json);
      setLoading(false);
    } catch (e) {
      console.error(e);
      setError("Failed to load user.");
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function updateRole(nextRole: Role) {
    if (!user) return;
    const ok = confirm(`Change role for ${user.email} to ${nextRole}?`);
    if (!ok) return;

    setSaving("role");
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to change role.");
        setSaving(null);
        return;
      }
      await load();
      setSaving(null);
    } catch (e) {
      console.error(e);
      setError("Failed to change role.");
      setSaving(null);
    }
  }

  async function updateBlocked(nextBlocked: boolean) {
    if (!user) return;
    const action = nextBlocked ? "block" : "unblock";
    const ok = confirm(`Are you sure you want to ${action} ${user.email}?`);
    if (!ok) return;

    setSaving("block");
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/block`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBlocked: nextBlocked }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to update block status.");
        setSaving(null);
        return;
      }
      await load();
      setSaving(null);
    } catch (e) {
      console.error(e);
      setError("Failed to update block status.");
      setSaving(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[18px] font-semibold">User details</h2>
          <p className="text-[12px] text-textSecondary">
            Metadata only — no conversation/message content is shown.
          </p>
        </div>
        <Link
          href="/admin/users"
          className="text-[12px] text-[var(--blue)] hover:underline"
        >
          ← Back to users
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-[13px] text-red-200">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[13px] text-textSecondary">
          Loading...
        </div>
      )}

      {!loading && user && (
        <>
          {/* Basic profile */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="text-[12px] text-textSecondary">Email</div>
                <div className="text-[14px] font-semibold text-textPrimary">
                  {user.email}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="text-[12px] text-textSecondary">Name</div>
                    <div className="text-[13px] text-textPrimary">{user.name || "-"}</div>
                  </div>

                  <div>
                    <div className="text-[12px] text-textSecondary">Language</div>
                    <div className="text-[13px] text-textPrimary">
                      {user.preferredLanguage || "-"}
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] text-textSecondary">Created</div>
                    <div className="text-[13px] text-textPrimary">
                      {fmtDate(user.createdAt)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="text-[12px] text-textSecondary">Last login</div>
                    <div className="text-[13px] text-textPrimary">
                      {fmtDate(user.lastLoginAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-textSecondary">Last seen</div>
                    <div className="text-[13px] text-textPrimary">
                      {fmtDate(user.lastSeenAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-textSecondary">Status</div>
                    <div className="text-[13px] text-textPrimary">
                      {user.isBlocked ? "Blocked" : "Active"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2 sm:min-w-[220px]">
                <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                  <div className="text-[12px] text-textSecondary mb-1">Role</div>
                  <div className="flex items-center gap-2">
                    <select
                      className="w-full rounded-md border border-white/10 bg-[var(--bg-third)] px-2 py-2 text-[13px] text-textPrimary outline-none"
                      value={user.role}
                      disabled={saving === "role"}
                      onChange={(e) => updateRole(e.target.value as Role)}
                    >
                      <option value="USER">USER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </div>
                </div>

                <button
                  className={`rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
                    user.isBlocked
                      ? "bg-white/10 text-textPrimary hover:bg-white/15"
                      : "bg-red-500/80 text-white hover:bg-red-500"
                  }`}
                  disabled={saving === "block"}
                  onClick={() => updateBlocked(!user.isBlocked)}
                >
                  {saving === "block"
                    ? "Saving..."
                    : user.isBlocked
                    ? "Unblock user"
                    : "Block user"}
                </button>

                <div className="text-[11px] text-textSecondary">
                  Admin actions are recorded in usage logs.
                </div>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="text-[11px] uppercase tracking-wide text-textSecondary">
                Conversations
              </div>
              <div className="text-2xl font-semibold text-textPrimary">
                {data.stats.convCount}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="text-[11px] uppercase tracking-wide text-textSecondary">
                Messages
              </div>
              <div className="text-2xl font-semibold text-textPrimary">
                {data.stats.msgCount}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="text-[11px] uppercase tracking-wide text-textSecondary">
                Top models
              </div>

              {topModels.length === 0 ? (
                <div className="mt-2 text-[13px] text-textSecondary">-</div>
              ) : (
                <ul className="mt-2 space-y-1 text-[13px] text-textPrimary">
                  {topModels.map((m, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-3">
                      <span className="truncate">
                        {(m.provider ?? "unknown") + " / " + (m.model ?? "unknown")}
                      </span>
                      <span className="text-textSecondary">{m._count._all}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
