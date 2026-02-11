"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
import {
  FiX,
  FiMenu,
  FiLogOut,
  FiSettings,
  FiArrowUpRight,
  FiCheck,
  FiCreditCard,
  FiEdit,
  FiEdit2,
  FiTrash2,
  FiMoreHorizontal,
} from "react-icons/fi";
import { useI18n } from "@/context/I18nContext";
import type { LangCode } from "@/lib/i18n";
import SettingsModal from "@/components/settings/SettingsModal";
import { useMe } from "@/context/MeContext";

type ConversationSummary = {
  id: string;
  title: string;
  createdAt: string;
};

type UserProfile = {
  id: string;
  email: string;
  name: string | null;
  preferredLanguage: string;
  role?: "USER" | "ADMIN";
  isBlocked?: boolean;
};

type ChatSidebarProps = {
  conversations: ConversationSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;

  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;

  isOpen?: boolean;
  onClose?: () => void;

  // ✅ NEW
  onOpenAuth?: () => void;
  onAfterLogout?: () => void;
};

async function postJSON(url: string, body?: any) {
  const res = await fetch(url, {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "include",
  });

  let json: any = null;
  try {
    json = await res.json();
  } catch { }

  if (!res.ok) {
    const msg = json?.error || json?.message || `${res.status} ${res.statusText}`;
    throw new Error(msg);
  }
  return json;
}

export default function ChatSidebar({
  conversations,
  selectedId,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  isOpen = false,
  onClose,
  onOpenAuth,
  onAfterLogout,
}: ChatSidebarProps) {
  const { t } = useI18n();
  const { lang, setLang } = useI18n();
  const router = useRouter();
  const pathname = usePathname();

  const { me, refresh } = useMe();

  const isLoadingMe = me === null;
  const isAuthed = me?.isAuthenticated === true;

  const isPremium = isAuthed ? me.hasPremium : false;
  const dailyRemaining =
    isAuthed && typeof (me as any).dailyRemaining === "number"
      ? (me as any).dailyRemaining
      : 0;

  // show upgrade CTA only when free limit reached (authed only)
  const shouldShowUpgrade = isAuthed && !isPremium && dailyRemaining === 0;

  // Disable new chat only when authed free limit reached
  const canCreateConversation = !shouldShowUpgrade;

  const planLabel = isAuthed ? (isPremium ? "Pro" : t.sidebar.freePlan) : "";

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const [profileLoading, setProfileLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const LANGUAGE_OPTIONS: { code: LangCode; label: string }[] = [
    { code: "en", label: "English" },
    { code: "es", label: "Español" },
  ];
  const currentLangLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === lang)?.label || "English";

  const toggleDesktop = () => setIsCollapsed((prev) => !prev);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // ✅ Load profile ONLY when authed
  useEffect(() => {
    let mounted = true;

    if (!isAuthed) {
      setUserProfile(null);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    fetch("/api/user/profile", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load profile");
        return res.json();
      })
      .then((data) => {
        if (!mounted) return;
        setUserProfile(data.user as UserProfile);
      })
      .catch((err) => console.error("Profile load error:", err))
      .finally(() => mounted && setProfileLoading(false));

    return () => {
      mounted = false;
    };
  }, [isAuthed]);

  // Optional refresh when returning from Stripe
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isUserMenuOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
        setIsLangMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isUserMenuOpen]);

  // Close menu on outside click (rename/delete menu)
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-conv-menu]")) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const goPricing = () => {
    setIsUserMenuOpen(false);
    onClose?.();
    router.push(`/pricing?from=${encodeURIComponent(pathname || "/chat")}`);
  };

  const openPortal = async () => {
    try {
      const { url } = await postJSON("/api/stripe/portal");
      window.location.href = url;
    } catch (e: any) {
      alert(e?.message || "Portal failed");
    }
  };

  const cancelPlan = async () => {
    try {
      await postJSON("/api/subscription/cancel");
      alert("Cancellation scheduled. You keep access until period end.");
      await refresh();
    } catch (e: any) {
      alert(e?.message || "Cancel failed");
    }
  };

  const cancelAtPeriodEnd = isAuthed ? !!me.subscription?.cancelAtPeriodEnd : false;
  const hasSub = isAuthed ? !!me.subscription : false;

  const cancelRenameRef = useRef(false);
  const committingRef = useRef(false);

  async function commitRename(id: string, originalTitle: string) {
    if (committingRef.current) return;

    const next = renameValue.trim();

    if (!next || next === originalTitle.trim()) {
      setRenamingId(null);
      setRenameValue("");
      return;
    }

    committingRef.current = true;
    try {
      await onRename(id, next);
      setRenamingId(null);
      setRenameValue("");
    } finally {
      committingRef.current = false;
    }
  }

  // ✅ Logout goes to /chat (not /auth/login)
  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch (e) {
      console.error("Logout failed", e);
    } finally {
      await refresh().catch(() => { });
      onAfterLogout?.();
      onClose?.();
      router.replace("/chat");
    }
  };

  return (
    <>
      {isOpen && onClose && (
        <div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={onClose} />
      )}

      <aside
        className={`
          fixed md:relative inset-y-0 left-0 z-30 flex flex-col border-r border-white/[0.08]
          bg-[var(--bg-secondary)] px-2 py-3 transition-all duration-200
          ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          ${isCollapsed ? "w-16 md:w-16" : "w-64 md:w-64"}
        `}
      >
        {/* TOP AREA */}
        <div className="relative mb-4 flex items-center px-2">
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
            {isCollapsed && (
              <div className="absolute inset-0 hidden items-center justify-center rounded-md bg-[var(--hover-bg-secondary)] backdrop-blur group-hover:flex">
                <FiMenu className="text-textSecondary h-4 w-4" />
              </div>
            )}
          </button>

          {!isCollapsed && (
            <div className="ml-2 flex flex-col">
              <span className="text-[20px] font-semibold text-textPrimary">{t.appName}</span>
            </div>
          )}

          {!isCollapsed && (
            <button
              onClick={() => {
                if (typeof window !== "undefined" && window.innerWidth < 768) onClose?.();
                else toggleDesktop();
              }}
              className="absolute right-0 top-0 flex h-7 w-7 items-center justify-center rounded-md bg-transparent text-textSecondary hover:bg-[var(--hover-bg-secondary)]"
            >
              <FiX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* NEW CHAT */}
        <div className="mb-3 px-2">
          <button
            onClick={() => {
              if (isAuthed && !canCreateConversation) {
                goPricing();
                return;
              }
              onNewChat();
              onClose?.();
            }}
            disabled={isAuthed ? !canCreateConversation : false}
            className={
              isCollapsed
                ? `flex py-2 px-2 items-center justify-center rounded-md border border-white/[0.10] bg-transparent
                   ${!isAuthed || canCreateConversation ? "hover:bg-white/[0.04]" : "opacity-50 cursor-not-allowed"}`
                : `flex w-full items-center gap-2 rounded-md border border-white/[0.10] bg-transparent px-3 py-2 text-sm
                   ${!isAuthed || canCreateConversation ? "text-textPrimary hover:bg-white/[0.04]" : "text-textSecondary opacity-60 cursor-not-allowed"}`
            }
            type="button"
            title={isAuthed && !canCreateConversation ? "Upgrade to start a new chat" : undefined}
          >
            <FiEdit className="h-4 w-4" />
            {!isCollapsed && <span>{t.sidebar.newChat}</span>}
          </button>

          {/* Upgrade CTA only for authed free-limit reached */}
          {!isCollapsed && shouldShowUpgrade && (
            <button
              type="button"
              onClick={goPricing}
              className="mt-2 flex w-full items-center justify-between rounded-md border border-white/[0.10] px-3 py-2 text-sm text-textPrimary hover:bg-white/[0.04]"
            >
              <span>{t.sidebar.upgradePlan}</span>
              <FiArrowUpRight className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* ✅ AUTHED: chat list */}
        {isAuthed && (
          <div className="flex-1 overflow-y-auto px-2 pt-4">
            {!isCollapsed && (
              <div className="mb-2 px-2">
                <span className="text-[14px] tracking-wide text-textSecondary">
                  {t.sidebar.yourChats}
                </span>
              </div>
            )}

            <div className="space-y-1">
              {conversations.map((conv) =>
                isCollapsed ? (
                  <button
                    key={conv.id}
                    onClick={() => {
                      onSelect(conv.id);
                      onClose?.();
                    }}
                    className="flex w-full items-center justify-center rounded-md px-2 py-2 hover:bg-white/[0.04]"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${conv.id === selectedId ? "bg-[#00a3ff]" : "bg-gray-400"
                        }`}
                    />
                  </button>
                ) : (
                  <div
                    key={conv.id}
                    className={`group relative flex w-full items-center rounded-md px-2 py-2 text-sm ${conv.id === selectedId
                        ? "bg-white/[0.08] text-textPrimary"
                        : "text-textPrimary hover:bg-white/[0.04]"
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(conv.id);
                        onClose?.();
                      }}
                      className="flex-1 text-left"
                    >
                      <span className="line-clamp-1 pr-1">{conv.title}</span>
                    </button>

                    <button
                      type="button"
                      data-conv-menu
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId((prev) => (prev === conv.id ? null : conv.id));
                      }}
                      className="
                        ml-2 inline-flex h-7 w-7 items-center justify-center rounded-md
                        text-white hover:bg-white/10
                        opacity-100
                        md:opacity-0 md:group-hover:opacity-100
                      "
                      aria-label="Conversation menu"
                    >
                      <FiMoreHorizontal className="h-5 w-5" />
                    </button>

                    {openMenuId === conv.id && (
                      <div
                        data-conv-menu
                        className="absolute right-2 top-9 z-50 w-44 overflow-hidden rounded-md border border-white/10 bg-[var(--bg-secondary)] shadow-xl"
                      >
                        <button
                          type="button"
                          className="flex w-full gap-2 px-3 py-2 text-left text-sm text-textPrimary hover:bg-white/5"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(null);
                            setRenamingId(conv.id);
                            setRenameValue(conv.title);
                          }}
                        >
                          <FiEdit2 className="h-4 w-4" />
                          Rename
                        </button>

                        <button
                          type="button"
                          className="flex w-full gap-2 px-3 py-2 text-left text-sm text-red-300 hover:bg-red-500/10"
                          onClick={async (e) => {
                            e.stopPropagation();
                            setOpenMenuId(null);
                            const ok = confirm("Delete this conversation?");
                            if (!ok) return;
                            try {
                              await onDelete(conv.id);
                            } catch (err: any) {
                              alert(err?.message || "Delete failed");
                            }
                          }}
                        >
                          <FiTrash2 className="h-4 w-4" />
                          Delete
                        </button>
                      </div>
                    )}

                    {renamingId === conv.id && (
                      <div
                        data-conv-rename
                        className="absolute inset-0 z-50 flex items-center gap-2 rounded-md bg-[var(--bg-secondary)] px-2"
                      >
                        <input
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="w-full rounded-md border border-white/10 bg-transparent px-2 py-1 text-sm text-textPrimary outline-none"
                          onBlur={async () => {
                            if (cancelRenameRef.current) {
                              cancelRenameRef.current = false;
                              return;
                            }
                            try {
                              await commitRename(conv.id, conv.title);
                            } catch (err: any) {
                              alert(err?.message || "Rename failed");
                            }
                          }}
                          onKeyDown={async (e) => {
                            if (e.key === "Escape") {
                              cancelRenameRef.current = true;
                              setRenamingId(null);
                              setRenameValue("");
                              return;
                            }
                            if (e.key === "Enter") {
                              e.preventDefault();
                              try {
                                await commitRename(conv.id, conv.title);
                              } catch (err: any) {
                                alert(err?.message || "Rename failed");
                              }
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>
                )
              )}

              {conversations.length === 0 && !isCollapsed && (
                <div className="px-2 py-3 text-xs text-textSecondary">
                  No conversations yet. Start chatting to create one.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ✅ GUEST footer: Sign In at bottom (no extra description) */}
        {!isAuthed && (
          <div className="mt-auto border-t border-white/[0.08] px-2 pt-3">
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onOpenAuth?.();
              }}
              className="flex w-full items-center justify-between rounded-md border border-white/[0.10] px-3 py-2 text-sm text-textPrimary hover:bg-white/[0.04]"
            >
              <span>Sign In</span>
              <FiArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ✅ Footer: only show profile/subscription menu when authed */}
        {isAuthed && (
          <div ref={userMenuRef} className="mt-3 border-t border-white/[0.08] px-1 pt-3 text-xs relative">
            <button
              type="button"
              onClick={() => {
                setIsUserMenuOpen((prev) => !prev);
                setIsLangMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/5 transition"
            >
              <Image src="/user.png" alt="User avatar" width={26} height={26} className="rounded-md" />

              {!isCollapsed && (
                <>
                  <div className="flex min-w-0 flex-col text-left">
                    <span className="truncate text-textPrimary text-[14px]">
                      {userProfile?.name || userProfile?.email || "user@email.com"}
                    </span>
                    <span className="truncate text-[12px] text-textSecondary">
                      {profileLoading || isLoadingMe ? "Loading…" : planLabel}
                      {isPremium && cancelAtPeriodEnd ? (
                        <span className="ml-2 rounded bg-white/10 px-2 py-0.5 text-[11px] text-textSecondary">
                          cancel scheduled
                        </span>
                      ) : null}
                    </span>
                  </div>

                  {!isPremium && (
                    <span className="ml-auto rounded bg-white/[0.08] px-2 py-1 text-[12px] tracking-wide text-textSecondary">
                      {t.sidebar.upgrade}
                    </span>
                  )}
                </>
              )}
            </button>

            {isUserMenuOpen && (
              <div
                className={`
                  absolute z-50 rounded-lg border border-white/10 bg-[var(--bg-secondary)] shadow-lg
                  ${isCollapsed ? "bottom-15 left-0 ml-1 w-56" : "bottom-[110%] left-0 right-0"}
                `}
              >
                <button
                  type="button"
                  onClick={goPricing}
                  className="flex w-full items-center justify-between px-3 py-2 text-[14px] text-textPrimary hover:bg-white/5"
                >
                  <span>{t.sidebar.upgradePlan}</span>
                  <FiArrowUpRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    void openPortal();
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-[14px] text-textPrimary hover:bg-white/5"
                >
                  <span>Manage billing</span>
                  <FiCreditCard className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={!isPremium || !hasSub || cancelAtPeriodEnd}
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    void cancelPlan();
                  }}
                  className={`flex w-full items-center justify-between px-3 py-2 text-[14px]
                    ${!isPremium || !hasSub || cancelAtPeriodEnd
                      ? "text-textSecondary opacity-60 cursor-not-allowed"
                      : "text-red-300 hover:bg-red-500/10"
                    }`}
                >
                  <span>Cancel plan</span>
                  <span />
                </button>

                <div className="my-1 border-t border-white/10" />

                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsSettingsOpen(true);
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-[14px] text-textPrimary hover:bg-white/5"
                >
                  <span>{t.sidebar.settings}</span>
                  <FiSettings className="h-3.5 w-3.5" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsLangMenuOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between px-3 py-2 text-[14px] text-textPrimary hover:bg-white/5"
                  >
                    <span>{t.sidebar.language}</span>
                    <span className="flex items-center gap-1 rounded-full border border-white/20 px-2 py-0.5 text-[11px] text-textSecondary">
                      {currentLangLabel}
                    </span>
                  </button>

                  {isLangMenuOpen && (
                    <div className="absolute bottom-full left-36 right-0 z-50 mt-1 w-40 rounded-lg border border-white/10 bg-[var(--bg-secondary)] py-1 text-[14px] shadow-xl max-h-64 overflow-y-auto md:bottom-0 md:left-full md:right-auto md:mt-0 md:ml-2 md:w-56 md:max-h-64">
                      {LANGUAGE_OPTIONS.map((option) => (
                        <button
                          key={option.code}
                          type="button"
                          onClick={() => {
                            setLang(option.code);
                            setIsLangMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left text-textPrimary hover:bg-white/5"
                        >
                          <span>{option.label}</span>
                          {lang === option.code && <FiCheck className="h-3.5 w-3.5 text-textSecondary" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="my-1 border-t border-white/10" />

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-between px-3 py-2 text-[14px] text-red-300 hover:bg-red-500/10"
                >
                  <span>{t.sidebar.logout}</span>
                  <FiLogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {isAuthed && <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />}
    </>
  );
}
