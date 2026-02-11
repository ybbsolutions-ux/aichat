// components/admin/AdminSidebar.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  FiUsers,
  FiHome,
  FiCreditCard,
  FiCpu,
  FiActivity,
  FiCheck,
  FiLogOut,
  FiChevronDown,
  FiX,
  FiMenu,
} from "react-icons/fi";

type AdminSidebarProps = {
  admin: {
    id: string;
    email: string;
    name: string | null;
    preferredLanguage: string;
  };
  isOpen?: boolean;
  onClose?: () => void;
};

const navItems = [
  { href: "/admin", label: "Overview", icon: FiHome },
  { href: "/admin/users", label: "Users", icon: FiUsers },
  { href: "/admin/subscriptions", label: "Subscriptions", icon: FiCreditCard },
  { href: "/admin/models", label: "AI Models", icon: FiCpu },
  { href: "/admin/logs", label: "Logs", icon: FiActivity },
];

const LANGUAGE_OPTIONS = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  // { code: "th", label: "ไทย" },
  // { code: "lo", label: "ລາວ" },
];

export default function AdminSidebar({ admin, isOpen = false, onClose }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // local language (simple + works now)
  const [lang, setLangState] = useState<string>(() => {
    if (typeof window === "undefined") return "en";
    return localStorage.getItem("admin_lang") || admin.preferredLanguage || "en";
  });

  const currentLangLabel = useMemo(() => {
    return LANGUAGE_OPTIONS.find((o) => o.code === lang)?.label || "English";
  }, [lang]);

  // Close menus on outside click / ESC
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      const el = userMenuRef.current;
      if (!el) return;
      if (e.target instanceof Node && !el.contains(e.target)) {
        setIsUserMenuOpen(false);
        setIsLangMenuOpen(false);
      }
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsUserMenuOpen(false);
        setIsLangMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  function setLang(code: string) {
    setLangState(code);
    if (typeof window !== "undefined") {
      localStorage.setItem("admin_lang", code);
      document.documentElement.lang = code;
    }
    setIsLangMenuOpen(false);

    // Optional later: persist to backend (preferredLanguage) via API
    // fetch("/api/user/language", { method: "POST", headers: {...}, body: JSON.stringify({ language: code }) })
    //   .catch(() => {});
  }

  const toggleDesktop = () => setIsCollapsed((prev) => !prev);

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    } finally {
      setIsUserMenuOpen(false);
      setIsLangMenuOpen(false);
      router.push("/auth/login");
      router.refresh();
    }
  }

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && onClose && (
        <div
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
          onClick={onClose}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`
          fixed md:relative inset-y-0 left-0 z-30 flex flex-col border-r border-white/[0.08] 
          bg-[var(--bg-secondary)] px-2 py-3 transition-all duration-200
          ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          ${isCollapsed ? "w-16 md:w-16" : "w-64 md:w-64"}
        `}
      >
        {/* HEADER */}
        <div className="relative mb-4 flex items-center px-2">
          {/* LOGO + hover open button when collapsed */}
          <button
            onClick={() => isCollapsed && toggleDesktop()}
            className="group relative flex h-8 w-8 items-center justify-center rounded-md bg-[var(--bg-secondary)]"
          >
            <Image
              src="/logo/ai_multichat_dark_logo.png"
              alt="AI Multi-chat Platform"
              width={30}
              height={30}
              className="rounded-md"
            />

            {/* Hover overlay to indicate "open sidebar" */}
            {isCollapsed && (
              <div className="absolute inset-0 hidden items-center justify-center rounded-md bg-[var(--hover-bg-secondary)] backdrop-blur group-hover:flex">
                <FiMenu className="text-textSecondary h-4 w-4" />
              </div>
            )}
          </button>

          {/* TITLE (hidden when collapsed) */}
          {!isCollapsed && (
            <div className="ml-2 flex flex-col min-w-0">
              <div className="text-[13px] font-semibold text-textPrimary">
                Admin Panel
              </div>
              <div className="text-[11px] text-textSecondary truncate">
                {admin.name || admin.email}
              </div>
            </div>
          )}

          {/* RIGHT: close button (both mobile + desktop) */}
          {!isCollapsed && (
            <button
              onClick={() => {
                if (typeof window !== "undefined" && window.innerWidth < 768) {
                  // mobile: close slide-in sidebar
                  onClose?.();
                } else {
                  // desktop: collapse sidebar
                  toggleDesktop();
                }
              }}
              className={`absolute right-0 top-0 flex h-7 w-7 items-center justify-center 
                         rounded-md bg-transparent text-textSecondary 
                         hover:bg-[var(--hover-bg-secondary)]`}
            >
              <FiX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* NAV */}
        <nav className="flex-1 space-y-1 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const normalized = pathname.replace(/\/$/, "");

            const active =
              item.href === "/admin"
                ? normalized === "/admin"
                : normalized === item.href || normalized.startsWith(item.href + "/");

            const handleClick = () => {
              // Close sidebar on mobile when navigating
              if (typeof window !== "undefined" && window.innerWidth < 768 && onClose) {
                onClose();
              }
            };

            return isCollapsed ? (
              <Link
                key={item.href}
                href={item.href}
                onClick={handleClick}
                className={`flex items-center justify-center rounded-md px-2 py-2 ${
                  active
                    ? "bg-white/10 text-textPrimary"
                    : "text-textSecondary hover:bg-white/5"
                }`}
                title={item.label}
              >
                <Icon className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                onClick={handleClick}
                className={`flex items-center gap-2 rounded-md px-2 py-2 text-[13px] ${
                  active
                    ? "bg-white/10 text-textPrimary"
                    : "text-textSecondary hover:bg-white/5"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* FOOTER */}
        <div
          ref={userMenuRef}
          className="mt-3 border-t border-white/[0.08] px-1 pt-3 text-xs relative"
        >
          {/* Clickable user row */}
          <button
            type="button"
            onClick={() => {
              setIsUserMenuOpen((prev) => !prev);
              setIsLangMenuOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/5 transition"
          >
            <Image
              src="/user.png"
              alt="User avatar"
              width={26}
              height={26}
              className="rounded-md"
            />

            {!isCollapsed && (
              <>
                <div className="flex min-w-0 flex-col text-left">
                  <span className="truncate text-textPrimary text-[13px]">
                    {admin.email}
                  </span>
                  <span className="truncate text-[11px] text-textSecondary">
                    Admin
                  </span>
                </div>

                <FiChevronDown className="ml-auto h-4 w-4 text-textSecondary" />
              </>
            )}
          </button>

          {/* Dropdown menu */}
          {isUserMenuOpen && (
            <div
              className={`
                absolute z-50 rounded-lg border border-white/10 bg-[var(--bg-secondary)] shadow-lg
                ${
                  isCollapsed
                    ? "bottom-15 left-0 ml-1 w-55"
                    : "bottom-[110%] left-0 right-0"
                }
              `}
            >
              {/* Language row + submenu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsLangMenuOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-3 py-2 text-[13px] text-textPrimary hover:bg-white/5"
                >
                  <span>Language</span>
                  <span className="flex items-center gap-1 rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-textSecondary">
                    {currentLangLabel}
                  </span>
                </button>

                {isLangMenuOpen && (
                  <div
                    className="
                      absolute bottom-full left-35 right-0 z-50 mt-1 w-40 rounded-lg border border-white/10
                      bg-[var(--bg-secondary)] py-1 shadow-xl max-h-64 overflow-y-auto
                      md:bottom-0 md:left-full md:right-auto
                      md:mt-0 md:ml-2 md:w-56 md:max-h-64
                    "
                  >
                    {LANGUAGE_OPTIONS.map((option) => (
                      <button
                        key={option.code}
                        type="button"
                        onClick={() => {
                          setLang(option.code);
                          setIsLangMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] text-textPrimary hover:bg-white/5"
                      >
                        <span>{option.label}</span>
                        {lang === option.code && (
                          <FiCheck className="h-4 w-4 text-textSecondary" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-white/10" />

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-between px-3 py-2 text-[13px] text-red-300 hover:bg-red-500/10"
              >
                <span>Logout</span>
                <FiLogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}