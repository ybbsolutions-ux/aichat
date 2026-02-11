// context/MeContext.tsx
"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

type MeResponse =
  | {
    isAuthenticated: false;
    role: "ANONYMOUS";
    subscription: null;
    hasPremium?: false;
    user?: null;

    dailyLimit?: number;
    dailyUsed?: number;
    dailyRemaining?: number;
  }
  | {
    isAuthenticated: true;
    user: { id: string; email: string; role: "USER" | "ADMIN"; isBlocked: boolean; preferredLanguage: string };
    subscription:
    | { id: string; status: "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED" | "UNPAID"; plan: "MONTHLY" | "QUARTERLY"; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean }
    | null;
    hasPremium: boolean;
    dailyLimit: number;
    dailyUsed: number;
    dailyRemaining: number;
  };

type MeState = {
  me: MeResponse | null; // null = loading
  refresh: () => Promise<MeResponse | null>;
};

const MeContext = createContext<MeState | null>(null);

export function MeProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);

  const refresh = async () => {
    try {
      const res = await fetch("/api/me", {
        credentials: "include",
        cache: "no-store",
      });

      // If your /api/me returns 401 sometimes, normalize it to anonymous
      if (res.status === 401) {
        const anon: MeResponse = {
          isAuthenticated: false,
          role: "ANONYMOUS",
          subscription: null,
          hasPremium: false,
          dailyLimit: 0,
          dailyUsed: 0,
          dailyRemaining: 0,
        };
        setMe(anon);
        return anon;
      }

      const data = (await res.json()) as MeResponse;
      setMe(data);
      return data;
    } catch {
      // network error -> treat as anonymous (or keep previous, up to you)
      const anon: MeResponse = {
        isAuthenticated: false,
        role: "ANONYMOUS",
        subscription: null,
        hasPremium: false,
        dailyLimit: 0,
        dailyUsed: 0,
        dailyRemaining: 0,
      };
      setMe(anon);
      return anon;
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const value = useMemo(() => ({ me, refresh }), [me]); // refresh is stable enough here
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}

export function useMe() {
  const ctx = useContext(MeContext);
  if (!ctx) throw new Error("useMe must be used within MeProvider");
  return ctx;
}
