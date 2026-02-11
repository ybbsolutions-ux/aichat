'use client';

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiArrowRight, FiCheck, FiChevronRight } from "react-icons/fi";
import { HiArrowUp, HiChevronUp } from "react-icons/hi";

const FEATURES = [
  { title: "Multi-LLM Access", desc: "Tap into multiple AI models from one place." },
  { title: "Model Selection by Task", desc: "Pick the best model for research, coding, writing, or more." },
  { title: "Voice-Enabled Commands", desc: "Use voice to interact quickly (optional in MVP)." },
  { title: "5+ Languages Supported", desc: "A multilingual experience, built-in." },
];

const FAQS = [
  { q: "Is it free to use?", a: "You can browse and register for free. Chat access depends on subscription status and your policy settings." },
  { q: "What if I’m not satisfied?", a: "You can cancel anytime. Your access remains until the end of the billing period (or trial end)." },
  { q: "How do I cancel my subscription?", a: "From Billing/Portal. We set cancel_at_period_end in Stripe, and Stripe webhooks update your access." },
  { q: "What are the main features of the app?", a: "Multi-model chat, conversation history, language settings, and subscription-based access control." },
  { q: "Which AI models are available?", a: "OpenAI, Claude, Gemini, DeepSeek, and Grok (depending on enabled providers)." },
  { q: "Are there any hidden fees?", a: "No. Pricing is transparent and managed via Stripe Checkout and Billing." },
  { q: "Is my data secure?", a: "Use secure auth, strict RBAC, webhook-validated billing state, and audit logs for critical actions." },
];

/**
 * Small helper: smooth-scroll to an element by id, with sticky-header offset.
 */
function scrollToId(id: string, offsetPx: number) {
  const el = document.getElementById(id);
  if (!el) return;

  // Respect reduced motion
  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const top = el.getBoundingClientRect().top + window.scrollY - offsetPx;
  window.scrollTo({
    top,
    behavior: prefersReduced ? "auto" : "smooth",
  });
}

/**
 * Optional: subtle reveal animation when section comes into view.
 * (You can remove this if you only want smooth anchor scrolling.)
 */
function useRevealOnView() {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced) {
      setVisible(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { root: null, threshold: 0.12 }
    );

    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  return { ref, visible };
}

export default function HomePage() {
  // Keep this in sync with your sticky header height.
  // Your header looks ~64px tall -> use a little extra spacing.
  const HEADER_OFFSET = 80;

  const [showTopBtn, setShowTopBtn] = useState(false);

  const onNavClick = useCallback(
    (id: string) => (e: React.MouseEvent) => {
      e.preventDefault();
      scrollToId(id, HEADER_OFFSET);

      // Update the URL hash without jumping
      const url = new URL(window.location.href);
      url.hash = id;
      window.history.pushState({}, "", url.toString());
    },
    []
  );

  useEffect(() => {
    const onScroll = () => {
      setShowTopBtn(window.scrollY > 400);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // If user loads with a hash (#features / #pricing), scroll smoothly to it.
  useEffect(() => {
    const hash = window.location.hash?.replace("#", "");
    if (!hash) return;

    // Delay a tick so layout is ready
    const t = window.setTimeout(() => scrollToId(hash, HEADER_OFFSET), 50);
    return () => window.clearTimeout(t);
  }, []);

  const onBackToTop = useCallback(() => {
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });

    const url = new URL(window.location.href);
    url.hash = "";
    window.history.pushState({}, "", url.toString());
  }, []);

  // Reveal hooks (optional animation)
  const heroReveal = useRevealOnView();
  const featReveal = useRevealOnView();
  const priceReveal = useRevealOnView();
  const faqReveal = useRevealOnView();

  const revealClass = useMemo(
    () =>
      "transition-all duration-700 ease-out will-change-transform " +
      "motion-reduce:transition-none motion-reduce:transform-none motion-reduce:opacity-100",
    []
  );

  return (
    <div className="bg-white min-h-[100dvh] text-slate-900">
      {/* Top nav */}
      <header className="sticky top-0 z-50 border-b border-slate-900/5 bg-white/30 backdrop-blur-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="relative h-9 w-9">
              <Image
                src="/logo/ai_multichat_light_logo.png"
                alt="AI Multi-Chat"
                fill
                className="rounded-full object-contain"
              />
            </div>
            <span className="text-lg font-semibold tracking-tight">AI Multi-Chat</span>
          </div>

          <nav className="hidden items-center gap-6 text-md text-slate-900 md:flex">
            <a href="#features" onClick={onNavClick("features")} className="hover:text-slate-900">
              Features
            </a>
            <a href="#pricing" onClick={onNavClick("pricing")} className="hover:text-slate-900">
              Pricing
            </a>
          </nav>

          <Link
            href="/chat?auth=1"
            className="rounded-full bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Sign in
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section
        ref={(n) => (heroReveal.ref.current = n as any)}
        className={[
          "landing-grid relative min-h-[calc(100dvh-64px)] flex items-center",
          revealClass,
          heroReveal.visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3",
        ].join(" ")}
      >
        <div className="mx-auto max-w-6xl px-4">
          <div className="mx-auto max-w-4xl text-center">
            {/* top pills */}
            <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
              <span className="mb-6 w-full flex justify-center">
                <span className="h-9 flex items-center rounded-full border border-slate-900/15 bg-white px-3 text-sm text-slate-700 shadow-[0_8px_12px_-8px_rgba(15,23,42,0.18)] hover:shadow-[0_10px_18px_-10px_rgba(15,23,42,0.24)] transition-shadow">
                  25+ AI models available
                  <span className="ml-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                    New
                  </span>
                </span>
              </span>

              <span className="h-9 flex items-center rounded-full border border-slate-900/15 bg-white px-3 text-sm text-slate-700 shadow-[0_8px_12px_-8px_rgba(15,23,42,0.18)] hover:shadow-[0_10px_18px_-10px_rgba(15,23,42,0.24)] transition-shadow">
                Powered by <span className="ml-1 font-bold text-lg">GPT-5</span>
              </span>
              <span className="h-9 flex items-center rounded-full border border-slate-900/15 bg-white px-3 text-sm text-slate-700 shadow-[0_8px_12px_-8px_rgba(15,23,42,0.18)] hover:shadow-[0_10px_18px_-10px_rgba(15,23,42,0.24)] transition-shadow">
                Powered by <span className="ml-1 font-bold text-lg">Claude</span>
              </span>
              <span className="h-9 flex items-center rounded-full border border-slate-900/15 bg-white px-3 text-sm text-slate-700 shadow-[0_8px_12px_-8px_rgba(15,23,42,0.18)] hover:shadow-[0_10px_18px_-10px_rgba(15,23,42,0.24)] transition-shadow">
                Powered by <span className="ml-1 font-bold text-lg">Anthropic</span>
              </span>
            </div>

            <h1 className="mt-10 mb-8 text-5xl font-bold tracking-tight md:text-6xl lg:text-7xl">
              Your{" "}
              <span className="bg-gradient-to-r from-blue-600 to-blue-500 bg-clip-text text-transparent">
                Multi-Model
              </span>{" "}
              AI Chat Assistant
            </h1>

            <p className="mt-4 text-md text-slate-600 md:text-lg">
              Access OpenAI, Claude, Grok and more — all under one roof.
            </p>

            <div className="mt-8 flex items-center justify-center">
              <Link
                href="/chat?auth=1"
                className="inline-flex items-center gap-4 rounded-full bg-blue-600 px-10 py-4 text-md font-bold text-white shadow-sm hover:bg-blue-500"
              >
                Start Now <FiArrowRight />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section
        id="features"
        ref={(n) => (featReveal.ref.current = n as any)}
        className={[
          "mx-auto max-w-6xl px-4 py-14 md:py-20 scroll-mt-24",
          revealClass,
          featReveal.visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4",
        ].join(" ")}
      >
        <div className="text-center">
          <h2 className="mb-4 text-4xl font-bold md:text-5xl">
            Everything you need <span className="text-blue-600">in one place</span>
          </h2>
          <p className="mb-2 text-lg text-slate-600">
            Powerful features designed to enhance your AI experience
          </p>
        </div>

        <div className="mt-14 grid gap-12 md:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-900/10 bg-white p-8 shadow-sm">
              <div className="mb-2 flex items-center gap-4">
                <div className="h-12 w-12 rounded-xl bg-blue-50 text-blue-700 grid place-items-center text-sm font-bold">
                  ✦
                </div>
                <h3 className="text-xl font-semibold">{f.title}</h3>
              </div>
              <p className="ml-16 text-md text-slate-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section
        id="pricing"
        ref={(n) => (priceReveal.ref.current = n as any)}
        className={[
          "mx-auto max-w-6xl px-4 pt-20 pb-12 md:pb-20 scroll-mt-24",
          revealClass,
          priceReveal.visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4",
        ].join(" ")}
      >
        <div className="mb-15 text-center">
          <div className="text-lg font-semibold text-blue-600">Pricing</div>
          <h2 className="mt-2 text-3xl font-bold md:text-4xl">
            Choose the plan that&apos;s <br className="hidden md:block" />
            right for you
          </h2>
        </div>

        <div className="mx-auto mt-10 grid max-w-3xl gap-8 md:grid-cols-2">
          {/* Monthly */}
          <div className="rounded-2xl border border-slate-900/20 bg-white p-6 shadow-sm">
            <div className="pt-2 text-lg font-semibold">Monthly subscription</div>
            <div className="mt-2 h-px w-full bg-slate-900/20"></div>
            <div className="mt-2 flex items-end gap-1">
              <div className="text-3xl font-semibold">$29.99</div>
              <div className="pb-1 text-md text-slate-500">/ monthly</div>
            </div>

            <ul className="mt-5 space-y-2 text-sm text-slate-700">
              <li className="flex items-center gap-2"><FiCheck className="text-blue-600" /> Access to 25+ LLM models</li>
              <li className="flex items-center gap-2"><FiCheck className="text-blue-600" /> Unlimited switching between models</li>
              <li className="flex items-center gap-2"><FiCheck className="text-blue-600" /> Billed every month</li>
            </ul>

            <Link
              href="/chat?auth=1"
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Start $0.99 Trial
            </Link>
          </div>

          {/* Quarterly */}
          <div className="relative rounded-2xl border border-emerald-300 bg-white p-6 shadow-sm">
            <div className="absolute right-4 top-4 rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-semibold text-emerald-700">
              Most popular
            </div>

            <div className="pt-2 text-lg font-semibold">Quarterly subscription</div>
            <div className="mt-2 h-px w-full bg-slate-900/20"></div>
            <div className="mt-2 flex items-end gap-1">
              <div className="text-3xl font-semibold">$49.99</div>
              <div className="pb-1 text-md text-slate-500">/ 3 months</div>
            </div>

            <ul className="mt-5 space-y-2 text-sm text-slate-700">
              <li className="flex items-center gap-2"><FiCheck className="text-blue-600" /> Access to 25+ LLM models</li>
              <li className="flex items-center gap-2"><FiCheck className="text-blue-600" /> Unlimited switching between models</li>
              <li className="flex items-center gap-2"><FiCheck className="text-blue-600" /> Billed every 3 months</li>
            </ul>

            <Link
              href="/chat?auth=1"
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Get Started
            </Link>
          </div>
        </div>

        <div className="mt-8 text-center">
          <Link href="/pricing" className="text-md text-slate-500 hover:text-slate-900">
            See our detailed pricing <FiChevronRight className="inline" />
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section
        ref={(n) => (faqReveal.ref.current = n as any)}
        className={[
          "mx-auto max-w-6xl px-4 pb-16 md:pb-24",
          revealClass,
          faqReveal.visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4",
        ].join(" ")}
      >
        <div className="grid gap-10 md:grid-cols-[1fr_2fr] md:items-start">
          <div>
            <h2 className="text-4xl font-bold md:text-4xl lg:text-5xl">
              Frequently<br />Asked<br />Questions
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="group rounded-xl border border-slate-900/10 bg-white px-4 py-3 shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between text-md font-medium">
                  {item.q}
                  <span className="ml-3 text-slate-400 transition group-open:rotate-90">
                    <FiChevronRight />
                  </span>
                </summary>
                <div className="mt-4 text-sm text-slate-600 leading-6">{item.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-900/10 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="grid gap-8 md:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="relative h-8 w-8">
                  <Image
                    src="/logo/ai_multichat_light_logo.png"
                    alt="AI Multi-Chat"
                    fill
                    className="rounded-full object-contain"
                  />
                </div>
                <span className="text-lg font-semibold">AI Multi-Chat</span>
              </div>
              <p className="mt-3 text-sm text-slate-500">
                Copyright © {new Date().getFullYear()}. All rights reserved.
              </p>
            </div>

            <div>
              <div className="text-md font-semibold">Customer Support</div>
              <div className="mt-3 space-y-2 text-md text-slate-600">
                <Link href="/support" className="block hover:text-slate-900">Customer Support</Link>
                <Link href="/billing/cancel" className="block hover:text-slate-900">Cancel Subscription</Link>
              </div>
            </div>

            <div>
              <div className="text-md font-semibold">Legal</div>
              <div className="mt-3 space-y-2 text-md text-slate-600">
                <Link href="/legal/privacy" className="block hover:text-slate-900">Privacy Policy</Link>
                <Link href="/legal/terms" className="block hover:text-slate-900">Terms & Conditions</Link>
                <Link href="/legal/cookies" className="block hover:text-slate-900">Cookie Policy</Link>
              </div>
            </div>

            <div>
              <div className="text-md font-semibold">Help Center</div>
              <div className="mt-3 space-y-2 text-md text-slate-600">
                <Link href="/help" className="block hover:text-slate-900">Help Center</Link>
                <Link href="/pricing" className="block hover:text-slate-900">Pricing</Link>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-900/10 pt-6 text-xs text-slate-500">
            All trademarks referenced are the properties of their respective owners.
          </div>
        </div>
      </footer>

      {/* Back to top button (bottom-right, only when scrolled down) */}
      <button
        type="button"
        onClick={onBackToTop}
        aria-label="Back to top"
        className={[
          "fixed bottom-5 right-5 z-[60] rounded-full border border-slate-900/10 bg-white/80 backdrop-blur",
          "shadow-[0_10px_20px_-12px_rgba(15,23,42,0.40)] hover:bg-white",
          "px-4 py-3 flex items-center gap-2 text-sm font-semibold text-slate-800",
          "transition-all duration-300 ease-out",
          "motion-reduce:transition-none",
          showTopBtn ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-2 pointer-events-none",
        ].join(" ")}
      >
        <HiChevronUp className="text-lg" />
      </button>
    </div>
  );
}
