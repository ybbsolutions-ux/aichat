"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FiX, FiMail } from "react-icons/fi";

type Props = {
  open: boolean;
  forced?: boolean;
  conversationId: string | null;
  onClose: () => void;
  onConversationId: (id: string) => void;
};

function GoogleLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.1 0 5.9 1.1 8.1 3.1l6-6C34.5 2.9 29.6.9 24 .9 14.6.9 6.6 6.3 2.7 14.1l7 5.4C11.4 13.7 17.2 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-2.8-.4-4H24v7.6h12.5c-.3 2-1.8 5.1-5.2 7.1l7.1 5.5c4.2-3.9 6.7-9.6 6.7-16.2z" />
      <path fill="#FBBC05" d="M9.7 28.5c-.5-1.5-.8-3.1-.8-4.8s.3-3.3.8-4.8l-7-5.4C1.3 16.3.5 20.1.5 23.7s.8 7.4 2.2 10.6l7-5.8z" />
      <path fill="#34A853" d="M24 46.5c5.6 0 10.5-1.8 14-5l-7.1-5.5c-1.9 1.3-4.4 2.2-6.9 2.2-6.8 0-12.6-4.2-14.3-10.1l-7 5.8C6.6 41.7 14.6 46.5 24 46.5z" />
    </svg>
  );
}

function FacebookLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="#1877F2" />
      <path
        fill="#fff"
        d="M27.8 25.2h-3.1V36h-4.3V25.2h-2.4v-3.6h2.4v-2.3c0-2 1-5.1 5.1-5.1l3.7.02v3.6h-2.7c-.4 0-1 .2-1 .9v1.9h3.7l-.4 3.6z"
      />
    </svg>
  );
}

function AppleLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.365 1.43c0 1.14-.42 2.2-1.23 3.04-.83.86-2.2 1.53-3.37 1.44-.12-1.1.46-2.25 1.25-3.07.86-.88 2.33-1.53 3.35-1.41ZM20.5 17.06c-.55 1.26-.82 1.82-1.53 2.93-.99 1.54-2.39 3.46-4.13 3.48-1.55.01-1.95-1.01-4.05-1-2.1.01-2.54 1.02-4.09.99-1.74-.03-3.06-1.75-4.05-3.29C.84 17.3.1 13.92 1.73 11.39c1.18-1.86 3.05-2.95 4.8-2.95 1.78 0 2.9 1.01 4.37 1.01 1.43 0 2.3-1.02 4.35-1.02 1.56 0 3.2.86 4.38 2.33-3.85 2.11-3.23 7.64.87 9.3Z"
      />
    </svg>
  );
}

function MicrosoftLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#F25022" d="M1 1h10v10H1z" />
      <path fill="#7FBA00" d="M13 1h10v10H13z" />
      <path fill="#00A4EF" d="M1 13h10v10H1z" />
      <path fill="#FFB900" d="M13 13h10v10H13z" />
    </svg>
  );
}

function ProviderButton({
  href,
  onClick,
  disabled,
  icon,
  label,
  hintRight,
}: {
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  icon: React.ReactNode;
  label: string;
  hintRight?: string;
}) {
  const base =
    "flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition";
  const enabled =
    "border-white/10 bg-[var(--bg-third)] text-textPrimary hover:bg-[var(--hover-bg-secondary)] hover:border-white/20";
  const disabledCls =
    "border-white/10 bg-[var(--bg-third)]/40 text-[var(--text-secondary)] cursor-not-allowed";

  const content = (
    <>
      <span className="flex items-center gap-10">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/5">
          {icon}
        </span>
        {label}
      </span>
      <span className="text-xs text-textSecondary">{hintRight ?? "→"}</span>
    </>
  );

  if (disabled) {
    return (
      <button type="button" disabled className={`${base} ${disabledCls}`}>
        {content}
      </button>
    );
  }

  if (href) {
    return (
      <a href={href} className={`${base} ${enabled}`}>
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={`${base} ${enabled}`}>
      {content}
    </button>
  );
}

export default function AuthModal({
  open,
  forced = false,
  conversationId,
  onClose,
  onConversationId,
}: Props) {
  const router = useRouter();
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = useMemo(() => {
    const qp = conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : "";
    return `/chat${qp}`;
  }, [conversationId]);

  const googleHref = `/api/auth/google/start?from=${encodeURIComponent(from)}`;
  const facebookHref = `/api/auth/facebook/start?from=${encodeURIComponent(from)}`;

  async function ensureConversationId(): Promise<string> {
    if (conversationId) return conversationId;

    const res = await fetch("/api/conversations/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data?.conversationId) {
      throw new Error(data?.error || "Failed to create guest conversation");
    }

    onConversationId(data.conversationId);
    router.replace(`/chat?conversationId=${encodeURIComponent(data.conversationId)}&auth=1`);
    return data.conversationId;
  }


  async function handleEmailContinue() {
    setError(null);
    const e = email.trim().toLowerCase();
    if (!e) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);
    try {
      const cid = await ensureConversationId();

      const res = await fetch("/api/auth/email/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: e, conversationId: cid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to send email");

      router.push(
        `/check-email?email=${encodeURIComponent(e)}&conversationId=${encodeURIComponent(cid)}`
      );
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/55"
        onClick={() => {
          if (!forced) onClose();
        }}
      />

      {/* Dialog */}
      <div className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[var(--bg-secondary)]/95 shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur">
        {!forced && (
          <button
            onClick={onClose}
            className="absolute right-3 top-3 z-10 rounded-lg p-2 text-[var(--text-secondary)] hover:bg-white/5"
            aria-label="Close"
          >
            <FiX className="h-5 w-5" />
          </button>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* LEFT: intro */}
          <div className="relative hidden md:block">
            {/* subtle background */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,rgba(255,255,255,0.10),transparent_85%)]" />
            <div className="absolute inset-0 bg-gradient-to-b from-white/[0.06] via-transparent to-transparent" />

            <div className="relative h-full p-8">
              {/* brand row */}
              <div className="flex items-center gap-3">
                <Image
                  src="/logo/ai_multichat_dark_logo.png"
                  alt="AI Multi-Chat"
                  width={46}
                  height={46}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-1"
                />
                <div className="min-w-0">
                  <div className="text-xl font-semibold text-textPrimary leading-tight">
                    AI Multi-Chat
                  </div>
                  <div className="text-xs text-textSecondary">
                    One chat. Many AIs. Fewer headaches.
                  </div>
                </div>
              </div>

              {/* headline */}
              <div className="mt-7">
                <div className="text-[28px] font-semibold leading-tight text-textPrimary">
                  Switch models like a DJ 🎧
                </div>
                <div className="mt-2 text-sm leading-relaxed text-textSecondary">
                  Chat with multiple providers in one place — keep context, compare answers,
                  and move faster without juggling tabs.
                </div>
              </div>

              {/* fun “impact” card */}
              <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-textPrimary">Real-life impact</div>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-textSecondary">
                    totally scientific*
                  </span>
                </div>

                {/* mini comic */}
                <div className="mt-4 space-y-3">
                  {/* before */}
                  <div className="flex items-start gap-3">
                    <div className="mt-1 h-8 w-8 rounded-xl border border-white/10 bg-white/[0.03] flex items-center justify-center text-xs text-textSecondary">
                      You
                    </div>
                    <div className="flex-1 rounded-2xl border border-white/10 bg-[var(--bg-third)]/40 px-4 py-3">
                      <div className="text-xs text-textSecondary">Before</div>
                      <div className="mt-1 text-sm text-textPrimary">
                        “Wait… which tab had the good answer?”
                      </div>
                    </div>
                  </div>

                  {/* after */}
                  <div className="flex items-start gap-3">
                    <div className="mt-1 h-8 w-8 rounded-xl border border-white/10 bg-white/[0.03] flex items-center justify-center text-xs text-textSecondary">
                      AI
                    </div>
                    <div className="flex-1 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
                      <div className="text-xs text-textSecondary">After</div>
                      <div className="mt-1 text-sm text-textPrimary">
                        “All answers. One place. Your brain can rest now 😌”
                      </div>
                    </div>
                  </div>
                </div>

                {/* small perks row */}
                <div className="mt-5 flex flex-wrap gap-2">
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-textSecondary">
                    Compare outputs
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-textSecondary">
                    Keep history
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-textSecondary">
                    Upload files (signed in)
                  </span>
                </div>

                <div className="mt-3 text-[11px] text-textSecondary">
                  *Results may vary. Coffee still recommended.
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: auth */}
          <div className="p-6 md:p-8">
            <div>
              <h2 className="text-2xl font-semibold text-textPrimary">Sign up or Log in</h2>
              <p className="mt-1 text-sm text-textSecondary">
                Continue to unlock uploads, history, and premium models.
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <div className="mt-6 grid gap-3">
              <ProviderButton
                href={googleHref}
                icon={<GoogleLogo />}
                label="Continue with Google"
              />

              {/* <ProviderButton
                disabled
                href={facebookHref}
                icon={<FacebookLogo />}
                label="Continue with Facebook"
              />

              <ProviderButton
                disabled
                icon={<AppleLogo className="h-5 w-5 text-white" />}
                label="Continue with Apple"
              />

              <ProviderButton
                disabled
                icon={<MicrosoftLogo />}
                label="Continue with Microsoft"
              /> */}

              <ProviderButton
                onClick={() => setEmailOpen((v) => !v)}
                icon={<FiMail className="h-5 w-5" />}
                label="Continue with Email"
                hintRight={emailOpen ? "Hide" : "→"}
              />

              {emailOpen && (
                <div className="mt-2 space-y-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-sm text-textPrimary outline-none focus:border-[#00a3ff] focus:ring-1 focus:ring-[#00a3ff]"
                  />

                  <button
                    type="button"
                    onClick={handleEmailContinue}
                    disabled={loading}
                    className="w-full rounded-xl bg-[#00a3ff] py-2.5 text-sm font-semibold text-white hover:bg-[#17b2ff] disabled:opacity-60"
                  >
                    {loading ? "Sending link..." : "Send secure login link"}
                  </button>
                </div>
              )}
            </div>

            <p className="mt-5 text-center text-[11px] text-textSecondary">
              Login is required to proceed. Your data is safe and protected. By proceeding, you agree to our{" "}
              <a
                href="/terms"
                className="text-[#00a3ff] hover:underline"
              >
                Terms of Service
              </a>{" "}
              and read our{" "}
              <a
                href="/privacy"
                className="text-[#00a3ff] hover:underline"
              >
                Privacy Policy
              </a>.
            </p>

          </div>
        </div>
      </div>
    </div>
  );
}
