"use client";

import { useEffect, useMemo, useState } from "react";

type Provider = "OPENAI" | "CLAUDE" | "GEMINI" | "DEEPSEEK" | "GROK";

type Row = {
  id: string;
  provider: Provider;
  modelId: string;
  displayName: string;
  enabled: boolean;
  sortOrder: number;
  updatedAt: string;
};

type ApiResp = { models: Row[] };

export default function AdminModelsClient() {
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [provider, setProvider] = useState<Provider | "ALL">("ALL");
  const [data, setData] = useState<ApiResp | null>(null);

  const models = useMemo(() => {
    const list = data?.models ?? [];
    if (provider === "ALL") return list;
    return list.filter((m) => m.provider === provider);
  }, [data, provider]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/models", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to load models.");
        setData(null);
        setLoading(false);
        return;
      }
      setData(json);
      setLoading(false);
    } catch (e) {
      console.error(e);
      setError("Failed to load models.");
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggle(model: Row) {
    const nextEnabled = !model.enabled;
    const ok = confirm(
      `${nextEnabled ? "Enable" : "Disable"} model?\n\n${model.provider} / ${model.modelId}`
    );
    if (!ok) return;

    // optimistic UI
    setSavingId(model.id);
    setError(null);
    setData((prev) => {
      if (!prev) return prev;
      return {
        models: prev.models.map((m) =>
          m.id === model.id ? { ...m, enabled: nextEnabled } : m
        ),
      };
    });

    try {
      const res = await fetch(`/api/admin/models/${model.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Failed to update model.");
        await load(); // revert by reloading
        setSavingId(null);
        return;
      }
      setSavingId(null);
    } catch (e) {
      console.error(e);
      setError("Failed to update model.");
      await load(); // revert by reloading
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[18px] font-semibold">AI Models</h2>
        <p className="text-[12px] text-textSecondary">
          Toggle models on/off. Disabled models should disappear from the user model selector.
          Admin actions are logged.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <div className="text-[12px] text-textSecondary">Provider</div>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as any)}
          className="rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-[13px] text-textPrimary outline-none"
        >
          <option value="ALL">All</option>
          <option value="OPENAI">OPENAI</option>
          <option value="CLAUDE">CLAUDE</option>
          <option value="GEMINI">GEMINI</option>
          <option value="DEEPSEEK">DEEPSEEK</option>
          <option value="GROK">GROK</option>
        </select>

        <button
          onClick={load}
          className="ml-auto rounded-lg border border-white/10 bg-[#00a3ff] hover:bg-[#17b2ff] px-3 py-2 text-[13px] text-textPrimary"
        >
          Refresh
        </button>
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
              <th className="px-4 py-2">Provider</th>
              <th className="px-4 py-2">Display name</th>
              <th className="px-4 py-2">modelId</th>
              <th className="px-4 py-2">Enabled</th>
              <th className="px-4 py-2">Sort</th>
              <th className="px-4 py-2" />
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

            {!loading && models.map((m) => (
              <tr key={m.id} className="border-t border-white/5 hover:bg-white/5">
                <td className="px-4 py-2 text-textSecondary">{m.provider}</td>
                <td className="px-4 py-2 text-textPrimary">{m.displayName}</td>
                <td className="px-4 py-2 text-textSecondary">{m.modelId}</td>
                <td className="px-4 py-2 text-textSecondary">{m.enabled ? "Yes" : "No"}</td>
                <td className="px-4 py-2 text-textSecondary">{m.sortOrder}</td>
                <td className="px-4 py-2 text-right">
                  <button
                    disabled={savingId === m.id}
                    onClick={() => toggle(m)}
                    className={`rounded-md px-3 py-1 text-[12px] font-semibold transition disabled:opacity-50 ${
                      m.enabled
                        ? "bg-[#ef4444] text-white hover:bg-[#f87171]"
                        : "bg-[#00a3ff] text-white hover:bg-[#17b2ff]"
                    }`}
                  >
                    {savingId === m.id ? "Saving..." : m.enabled ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}

            {!loading && models.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-textSecondary">
                  No provider_configs found. Seed ProviderConfig rows first.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
