// lib/i18n.ts
import en from "@/locales/en/common";
import es from "@/locales/es/common";

export const SUPPORTED_LANGS = ["en", "es"] as const;
export type LangCode = (typeof SUPPORTED_LANGS)[number];

const dictionaries: Record<LangCode, typeof en> = {
  en,
  es,
};

export function getDictionary(lang: LangCode) {
  return dictionaries[lang] ?? dictionaries.en;
}
