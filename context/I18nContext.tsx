// context/I18nContext.tsx
"use client";

import { createContext, useContext, useState } from "react";
import { getDictionary, type LangCode } from "@/lib/i18n";

type I18nContextValue = {
  lang: LangCode;
  t: ReturnType<typeof getDictionary>;
  setLang: (lang: LangCode) => void;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLang,
  children,
}: {
  initialLang: LangCode;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<LangCode>(initialLang);
  const dict = getDictionary(lang);

  const setLang = (next: LangCode) => {
    setLangState(next);

    // cookie for SSR / guests
    document.cookie = `lang=${next}; path=/; max-age=${60 * 60 * 24 * 365}`;

    // sync with backend (logged-in users)
    fetch("/api/user/language", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: next }),
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        console.log("[LANG] /api/user/language response", res.status, json);
      })
      .catch((err) => {
        console.error("[LANG] /api/user/language error", err);
      });
  };

  return (
    <I18nContext.Provider value={{ lang, t: dict, setLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
