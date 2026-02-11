// app/auth/login/page.tsx
"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { FaGoogle, FaFacebookF } from "react-icons/fa";
import { useMe } from "@/context/MeContext";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get("from") || "/chat";

  const { refresh } = useMe();

  const oauthError = searchParams.get("error");
  const oauthErrorMessage =
    oauthError === "blocked"
      ? "Your account is blocked. Please contact support."
      : oauthError === "google_token"
        ? "Google login failed. Please try again."
        : oauthError === "google_no_code"
          ? "Google login was cancelled or failed."
          : oauthError === "google_no_id"
            ? "Google login failed (missing profile ID)."
            : oauthError === "facebook_token"
              ? "Facebook login failed. Please try again."
              : oauthError === "facebook_no_code"
                ? "Facebook login was cancelled or failed."
                : oauthError === "facebook_no_id"
                  ? "Facebook login failed (missing profile ID)."
                  : oauthError
                    ? "Login failed. Please try again."
                    : null;

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const googleHref = `/api/auth/google/start?from=${encodeURIComponent(from)}`;
  const facebookHref = `/api/auth/facebook/start?from=${encodeURIComponent(from)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        credentials: "include",
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to log in.");
        setLoading(false);
        return;
      }

      // force client auth state to update before going to protected routes
      await refresh();

      // Decide redirect
      const target =
        data.user?.role === "ADMIN"
          ? (from.startsWith("/admin") ? from : "/admin")
          : from;

      router.replace(target); // replace prevents back-loop
      router.refresh();       // ensures App Router re-reads cookies

    } catch (err) {
      console.error(err);
      setError("Unexpected error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[var(--bg-secondary)]/90 shadow-[0_20px_60px_rgba(0,0,0,0.6)] px-8 py-10 md:px-10 md:py-12">
        <h1 className="text-xl md:text-2xl font-semibold text-center mb-8">
          Welcome Back
        </h1>

        {(error || oauthErrorMessage) && (
          <p className="mb-4 text-xs text-red-400 text-center">
            {error || oauthErrorMessage}
          </p>
        )}

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="space-y-1 text-xs md:text-sm">
            <label className="block text-[var(--text-secondary)]">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 text-sm outline-none focus:border-[#00a3ff] focus:ring-1 focus:ring-[#00a3ff]"
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="space-y-1 text-xs md:text-sm">
            <label className="block text-[var(--text-secondary)]">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 pr-10 text-sm outline-none focus:border-[#00a3ff] focus:ring-1 focus:ring-[#00a3ff]"
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? (
                  <FiEyeOff className="h-4 w-4" />
                ) : (
                  <FiEye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              className="text-[11px] text-[#a855f7] hover:underline"
            >
              Forgot Password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full rounded-full bg-[#00a3ff] py-2.5 text-sm font-semibold text-white hover:bg-[#17b2ff] active:bg-[#0590dd] transition disabled:opacity-60"
          >
            {loading ? "Logging in..." : "Log In"}
          </button>
        </form>

        {/* Don't have an account */}
        <p className="mt-4 text-center text-[11px] text-[var(--text-secondary)]">
          Don&apos;t have an account?{" "}
          <Link
            href="/auth/register"
            className="text-[#00a3ff] hover:underline"
          >
            Sign up
          </Link>
        </p>

        {/* Divider */}
        <div className="my-6 flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          <div className="h-px flex-1 bg-white/10" />
          <span>OR</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        {/* Social login */}
        <div className="flex items-center justify-center gap-4">
          {/* Google */}
          <a
            href={googleHref}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[var(--bg-third)] hover:bg-[var(--hover-bg-secondary)] transition"
            aria-label="Continue with Google"
          >
            <FaGoogle className="h-4 w-4 text-[#ea4335]" />
          </a>

          {/* Facebook */}
          <a
            href={facebookHref}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[var(--bg-third)] hover:bg-[var(--hover-bg-secondary)] transition"
            aria-label="Continue with Facebook"
          >
            <FaFacebookF className="h-4 w-4 text-[#1877f2]" />
          </a>
        </div>

        <p className="mt-4 text-center text-[10px] text-[var(--text-secondary)]">
          © {new Date().getFullYear()} AI Multi-Chat. All rights reserved.
        </p>

      </div>
    </div>
  );
}
