"use client";
import { useEffect, useMemo, useState, useRef } from "react";

type ModelItem = {
  provider: string;
  modelId: string;
  label: string;
  enabled: boolean;
  premiumOnly: boolean;
  comingSoon: boolean;
};

export default function ModelSelector({
  value,
  onChange,
  isPremium,
}: {
  value: string | null;
  onChange: (modelId: string) => void;
  isPremium: boolean;
}) {
  const [models, setModels] = useState<ModelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetch("/api/models", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => mounted && setModels(d.models || []))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, ModelItem[]>();
    for (const m of models) {
      const key = m.provider;
      map.set(key, [...(map.get(key) || []), m]);
    }
    return Array.from(map.entries());
  }, [models]);

  const canUse = (m: ModelItem) => {
    if (!m.enabled) return false;
    if (m.premiumOnly && !isPremium) return false;
    return true;
  };

  const selectedModel = models.find((m) => m.modelId === value);
  const selectedLabel = selectedModel?.label || "Select model";

  const handleSelect = (modelId: string) => {
    onChange(modelId);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={loading}
        className="flex min-w-[200px] items-center justify-between rounded-lg bg-[#2f2f2f] px-3 py-2.5 text-sm text-white outline-none transition-colors hover:bg-[#3f3f3f] disabled:opacity-50"
      >
        <div className="flex items-center gap-2">
          <span className="font-normal">
            {loading ? "Loading..." : selectedLabel}
          </span>
        </div>
        <svg
          className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl bg-[var(--bg-third)] shadow-2xl">
          <div 
            className="max-h-[420px] overflow-y-auto py-1 scrollbar-thin"
            style={{
              scrollbarWidth: 'thin',
              scrollbarColor: '#4a4a4a #2f2f2f'
            }}
          >
            <style jsx>{`
              .scrollbar-thin::-webkit-scrollbar {
                width: 4px;
              }
              .scrollbar-thin::-webkit-scrollbar-track {
                background: #2f2f2f;
              }
              .scrollbar-thin::-webkit-scrollbar-thumb {
                background: #4a4a4a;
                border-radius: 2px;
              }
              .scrollbar-thin::-webkit-scrollbar-thumb:hover {
                background: #5a5a5a;
              }
            `}</style>
            
            {grouped.map(([provider, items], groupIndex) => (
              <div key={provider}>
                {/* Provider Header */}
                <div className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-white">
                  {provider}
                </div>
                
                {/* Model Items */}
                <div className="px-2">
                  {items.map((m) => {
                    const disabled = !canUse(m);
                    const isSelected = m.modelId === value;
                    const suffix = m.comingSoon
                      ? " (coming soon)"
                      : m.premiumOnly && !isPremium
                        ? " (Pro)"
                        : "";

                    return (
                      <button
                        key={m.modelId}
                        onClick={() => !disabled && handleSelect(m.modelId)}
                        disabled={disabled}
                        className={`w-full rounded-lg px-5 py-1.5 text-left text-[13px] transition-colors ${
                          isSelected
                            ? "bg-[#3a7bd5] text-white"
                            : disabled
                              ? "cursor-not-allowed text-[#808080]"
                              : "text-[#ececec] hover:bg-[#3f3f3f]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-normal">
                            {m.label}
                            {suffix && (
                              <span className="ml-1 text-[11px] text-[#b0b0b0]">
                                {suffix}
                              </span>
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                
                {/* Divider between groups */}
                {groupIndex < grouped.length - 1 && (
                  <div className="my-1.5 mx-2 border-t border-[#4a4a4a]" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}