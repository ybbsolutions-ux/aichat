"use client";

import { useEffect, useMemo, useState } from "react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
} from "recharts";

type DashboardResp = {
    userCount: number;
    activeSubscriberCount: number;
    messagesTotal: number;
    messagesPerDay: { day: string; count: number }[];
    messagesPerWeek: { week: string; count: number }[];
    topModels: Array<{
        provider: string | null;
        model: string | null;
        _count: { _all: number };
    }>;
};

function barPct(value: number, max: number) {
    if (max <= 0) return 0;
    return Math.round((value / max) * 100);
}

function shortDayLabel(ymd: string) {
    // "2025-12-14" -> "12-14"
    return ymd.slice(5);
}

function shortWeekLabel(ymd: string) {
    // show week start "YYYY-MM-DD" -> "MM-DD"
    return ymd.slice(5);
}

export default function AdminOverviewClient() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<DashboardResp | null>(null);

    async function load() {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
            const json = await res.json();
            if (!res.ok) {
                setError(json?.error || "Failed to load dashboard.");
                setData(null);
                setLoading(false);
                return;
            }
            setData(json);
            setLoading(false);
        } catch (e) {
            console.error(e);
            setError("Failed to load dashboard.");
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, []);

    const maxDay = useMemo(() => {
        const arr = data?.messagesPerDay ?? [];
        return Math.max(0, ...arr.map((x) => x.count));
    }, [data]);

    const maxWeek = useMemo(() => {
        const arr = data?.messagesPerWeek ?? [];
        return Math.max(0, ...arr.map((x) => x.count));
    }, [data]);

    return (
        <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-[18px] font-semibold">Overview</h2>
                    <p className="text-[12px] text-textSecondary">
                        Usage metrics are based on UsageLog (metadata only).
                    </p>
                </div>

                <button
                    onClick={load}
                    className="rounded-lg border border-white/10 bg-[#00a3ff] hover:bg-[#17b2ff] px-3 py-2 text-[13px] text-textPrimary"
                >
                    Refresh
                </button>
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

            {!loading && data && (
                <>
                    {/* Cards */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                            <div className="text-[11px] uppercase tracking-wide text-textSecondary">
                                Users
                            </div>
                            <div className="text-2xl font-semibold text-textPrimary">
                                {data.userCount}
                            </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                            <div className="text-[11px] uppercase tracking-wide text-textSecondary">
                                Active subscribers
                            </div>
                            <div className="text-2xl font-semibold text-textPrimary">
                                {data.activeSubscriberCount}
                            </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                            <div className="text-[11px] uppercase tracking-wide text-textSecondary">
                                Messages total
                            </div>
                            <div className="text-2xl font-semibold text-textPrimary">
                                {data.messagesTotal}
                            </div>
                        </div>

                        {/* Top models */}
                        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                            <div className="mb-3 text-[14px] font-semibold text-textPrimary">
                                Most used models (from UsageLog)
                            </div>

                            {data.topModels.length === 0 ? (
                                <div className="text-[13px] text-textSecondary">-</div>
                            ) : (
                                <div className="space-y-2">
                                    {data.topModels.map((m, idx) => (
                                        <div
                                            key={idx}
                                            className="flex items-center justify-between gap-3"
                                        >
                                            <div className="truncate text-[13px] text-textPrimary">
                                                {(m.provider ?? "unknown") + " / " + (m.model ?? "unknown")}
                                            </div>
                                            <div className="text-[13px] text-textSecondary">
                                                {m._count._all}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Messages per day */}
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <div className="text-[14px] font-semibold text-textPrimary">
                                Messages per day (last 14 days)
                            </div>
                        </div>

                        <div className="h-[260px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={data.messagesPerDay}>
                                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                                    <XAxis
                                        dataKey="day"
                                        tickFormatter={shortDayLabel}
                                        tick={{ fontSize: 12 }}
                                    />
                                    <YAxis tick={{ fontSize: 12 }} />
                                    <Tooltip
                                        formatter={(value: any) => [value, "Messages"]}
                                        labelFormatter={(label: any) => `Date: ${label}`}
                                    />
                                    <Bar dataKey="count" fill="#00a3ff"/>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Messages per week */}
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <div className="text-[14px] font-semibold text-textPrimary">
                                Messages per week (last 12 weeks)
                            </div>
                        </div>

                        <div className="h-[260px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={data.messagesPerWeek}>
                                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                                    <XAxis
                                        dataKey="week"
                                        tickFormatter={shortWeekLabel}
                                        tick={{ fontSize: 12 }}
                                    />
                                    <YAxis tick={{ fontSize: 12 }} />
                                    <Tooltip
                                        formatter={(value: any) => [value, "Messages"]}
                                        labelFormatter={(label: any) => `Week starting: ${label}`}
                                    />
                                    <Bar dataKey="count"  fill="#00a3ff" />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
