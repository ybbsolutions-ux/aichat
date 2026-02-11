"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { FaGoogle, FaFacebookF } from "react-icons/fa";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to register.");
        setLoading(false);
        return;
      }

      // Auto-logged in from API → go to chat
      router.push("/chat");
    } catch (err) {
      console.error(err);
      setError("Unexpected error. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[var(--bg-secondary)]/90 shadow-[0_20px_60px_rgba(0,0,0,0.6)] px-8 py-10 md:px-10 md:py-12">
        <h1 className="text-xl md:text-2xl font-semibold text-center mb-8">
          Create Account
        </h1>

        {error && (
          <p className="mb-4 text-xs text-red-400 text-center">{error}</p>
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

          {/* Password */}
          <div className="space-y-1 text-xs md:text-sm">
            <label className="block text-[var(--text-secondary)]">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 pr-10 text-sm outline-none focus:border-[#00a3ff] focus:ring-1 focus:ring-[#00a3ff]"
                placeholder="Create a password"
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

          {/* Confirm */}
          <div className="space-y-1 text-xs md:text-sm">
            <label className="block text-[var(--text-secondary)]">
              Confirm Password
            </label>
            <div className="relative">
              <input
                type={showConfirmPassword ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[var(--bg-third)] px-3 py-2 pr-10 text-sm outline-none focus:border-[#00a3ff] focus:ring-1 focus:ring-[#00a3ff]"
                placeholder="Repeat your password"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {showConfirmPassword ? (
                  <FiEyeOff className="h-4 w-4" />
                ) : (
                  <FiEye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full rounded-full bg-[#00a3ff] py-2.5 text-sm font-semibold text-white hover:bg-[#17b2ff] active:bg-[#0590dd] transition disabled:opacity-60"
          >
            {loading ? "Signing up..." : "Sign up"}
          </button>
        </form>

        {/* Already have account */}
        <p className="mt-4 text-center text-[11px] text-[var(--text-secondary)]">
          Already have an account?{" "}
          <Link href="/auth/login" className="text-[#00a3ff] hover:underline">
            Log in
          </Link>
        </p>

        {/* Divider */}
        <div className="my-6 flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
          <div className="h-px flex-1 bg-white/10" />
          <span>OR</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        {/* Social sign up */}
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[var(--bg-third)] hover:bg-[var(--hover-bg-secondary)] transition"
          >
            <FaGoogle className="h-4 w-4 text-[#ea4335]" />
          </button>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[var(--bg-third)] hover:bg-[var(--hover-bg-secondary)] transition"
          >
            <FaFacebookF className="h-4 w-4 text-[#1877f2]" />
          </button>
        </div>

        <p className="mt-4 text-center text-[10px] text-[var(--text-secondary)]">
          © 2025 AI Multi-Chat. All rights reserved.
        </p>
      </div>
    </div>
  );
}
