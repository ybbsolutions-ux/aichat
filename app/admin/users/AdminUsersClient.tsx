"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Role = "USER" | "ADMIN";

type AdminUsersResponse = {
    page: number;
    pageSize: number;
    total: number;
    users: Array<{
        id: string;
        email: string;
        name: string | null;
        role: Role;
        isBlocked: boolean;
        preferredLanguage: string;
        createdAt: string;
        lastLoginAt: string | null;
        lastSeenAt: string | null;
    }>;
};

function fmtDate(d: string | null | undefined) {
    if (!d) return "-";
    try {
        return new Date(d).toISOString().slice(0, 10);
    } catch {
        return "-";
    }
}

export default function AdminUsersClient() {
    const [q, setQ] = useState("");
    const [role, setRole] = useState<Role | "ALL">("ALL");
    const [page, setPage] = useState(1);
    const [pageSize] = useState(20);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<AdminUsersResponse | null>(null);

    const [blocked, setBlocked] = useState<"ALL" | "ACTIVE" | "BLOCKED">("ALL");
    const [createdFrom, setCreatedFrom] = useState(""); // YYYY-MM-DD
    const [createdTo, setCreatedTo] = useState(""); // YYYY-MM-DD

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
        if (role !== "ALL") params.set("role", role);
        if (blocked === "ACTIVE") params.set("blocked", "false");
        if (blocked === "BLOCKED") params.set("blocked", "true");
        if (createdFrom) params.set("createdFrom", createdFrom);
        if (createdTo) params.set("createdTo", createdTo);

        try {
            const res = await fetch(`/api/admin/users?${params.toString()}`, {
                cache: "no-store",
            });
            const json = await res.json();

            if (!res.ok) {
                setError(json?.error || "Failed to load users.");
                setData(null);
                setLoading(false);
                return;
            }

            setData(json);
            setLoading(false);
        } catch (e) {
            console.error(e);
            setError("Failed to load users.");
            setLoading(false);
        }
    }

    // reload on filter/page changes
    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, pageSize, role, blocked, createdFrom, createdTo]);

    // when query changes, reset to page 1 (manual reload via button)
    function applySearch() {
        setPage(1);
        load();
    }

    return (
        <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-[18px] font-semibold">Users</h2>
                    <p className="text-[12px] text-textSecondary">
                        Metadata only. No message or conversation content is shown.
                    </p>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-center gap-2">
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") applySearch();
                        }}
                        placeholder="Search by email..."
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
                    <div className="text-[12px] text-textSecondary">Role</div>
                    <select
                        value={role}
                        onChange={(e) => {
                            setPage(1);
                            setRole(e.target.value as any);
                        }}
                        className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
                    >
                        <option value="ALL">All</option>
                        <option value="USER">USER</option>
                        <option value="ADMIN">ADMIN</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <div className="text-[12px] text-textSecondary">Status</div>
                    <select
                        value={blocked}
                        onChange={(e) => {
                            setPage(1);
                            setBlocked(e.target.value as any);
                        }}
                        className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
                    >
                        <option value="ALL">All</option>
                        <option value="ACTIVE">Active</option>
                        <option value="BLOCKED">Blocked</option>
                    </select>
                </div>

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

            {error && (
                <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-[13px] text-red-200">
                    {error}
                </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/5">
                <table className="min-w-full text-left text-[13px]">
                    <thead className="bg-white/5 text-textSecondary">
                        <tr>
                            <th className="px-4 py-2">Email</th>
                            <th className="px-4 py-2">Name</th>
                            <th className="px-4 py-2">Role</th>
                            <th className="px-4 py-2">Status</th>
                            <th className="px-4 py-2">Created</th>
                            <th className="px-4 py-2">Last seen</th>
                            <th className="px-4 py-2" />
                        </tr>
                    </thead>

                    <tbody>
                        {loading && (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-4 py-4 text-center text-[13px] text-textSecondary"
                                >
                                    Loading...
                                </td>
                            </tr>
                        )}

                        {!loading &&
                            (data?.users ?? []).map((u) => (
                                <tr
                                    key={u.id}
                                    className="border-t border-white/5 hover:bg-white/5"
                                >
                                    <td className="px-4 py-2 text-textPrimary">{u.email}</td>
                                    <td className="px-4 py-2 text-textSecondary">
                                        {u.name || "-"}
                                    </td>
                                    <td className="px-4 py-2 text-textSecondary">{u.role}</td>
                                    <td className="px-4 py-2 text-textSecondary">
                                        {u.isBlocked ? "Blocked" : "Active"}
                                    </td>
                                    <td className="px-4 py-2 text-textSecondary">
                                        {fmtDate(u.createdAt)}
                                    </td>
                                    <td className="px-4 py-2 text-textSecondary">
                                        {fmtDate(u.lastSeenAt)}
                                    </td>
                                    <td className="px-4 py-2 text-right">
                                        <Link
                                            href={`/admin/users/${u.id}`}
                                            className="text-[12px] text-[#00a3ff] hover:underline"
                                        >
                                            View details
                                        </Link>
                                    </td>
                                </tr>
                            ))}

                        {!loading && (data?.users?.length ?? 0) === 0 && (
                            <tr>
                                <td
                                    colSpan={7}
                                    className="px-4 py-4 text-center text-[13px] text-textSecondary"
                                >
                                    No users found.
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
                            <span className="text-textPrimary">
                                {(data.page - 1) * data.pageSize + 1}
                            </span>{" "}
                            to{" "}
                            <span className="text-textPrimary">
                                {Math.min(data.page * data.pageSize, data.total)}
                            </span>{" "}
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
