"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

export default function CheckEmailPage() {
  const sp = useSearchParams();
  const email = sp.get("email") || "";

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[var(--bg-secondary)]/90 shadow-[0_20px_60px_rgba(0,0,0,0.6)] px-8 py-10 md:px-10 md:py-12">
        <h1 className="text-xl md:text-2xl font-semibold text-center mb-3">
          Check your inbox
        </h1>

        <p className="text-center text-sm text-[var(--text-secondary)]">
          We sent a secure sign-in link{email ? ` to ${email}` : ""}.
        </p>

        <div className="mt-6 rounded-xl border border-white/10 bg-[var(--bg-third)] p-4 text-xs text-[var(--text-secondary)] leading-5">
          <p className="mb-2">1) Open your email inbox.</p>
          <p className="mb-2">2) Click the secure sign-in link.</p>
          <p>3) You’ll be signed in automatically.</p>
        </div>

        <p className="mt-6 text-center text-[11px] text-[var(--text-secondary)]">
          Didn’t receive it? Check spam/junk, then try again from the sign-in dialog.
        </p>

        <div className="mt-6 flex flex-col items-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <div>
            Need help?{" "}
            <a
              href="mailto:support@agoraai.chat"
              className="text-[#00a3ff] hover:underline"
            >
              Contact Support
            </a>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/terms" className="hover:underline">
              Terms of Service
            </Link>
            <span className="opacity-50">•</span>
            <Link href="/privacy" className="hover:underline">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
