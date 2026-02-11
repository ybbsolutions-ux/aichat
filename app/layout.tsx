// app/layout.tsx
import "./globals.css";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { I18nProvider } from "@/context/I18nContext";
import { SUPPORTED_LANGS, type LangCode } from "@/lib/i18n";
import { MeProvider } from "@/context/MeContext";
import { Inter } from "next/font/google";

export const metadata = {
  title: "AI Multichat MVP",
  description: "Chat-style MVP UI",
};

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans", // IMPORTANT
});

export default async function RootLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const langFromCookie = cookieStore.get("lang")?.value as LangCode | undefined;
  const initialLang: LangCode = SUPPORTED_LANGS.includes(langFromCookie ?? "en")
    ? (langFromCookie as LangCode)
    : "en";

  return (
    <html lang={initialLang} className={inter.variable}>
      <body className="bg-[var(--bg-primary)] text-gray-100 antialiased font-sans">
        <I18nProvider initialLang={initialLang}>
          <MeProvider>{children}</MeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
