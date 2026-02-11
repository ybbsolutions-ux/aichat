// components/settings/SettingsModal.tsx
"use client";

import { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import { useI18n } from "@/context/I18nContext";
import { SUPPORTED_LANGS, type LangCode } from "@/lib/i18n";
import { FiChevronDown } from "react-icons/fi";

type Props = {
    isOpen: boolean;
    onClose: () => void;
};

type UserProfile = {
    id: string;
    email: string;
    name: string | null;
    preferredLanguage: string;
    createdAt: string;
};

export default function SettingsModal({ isOpen, onClose }: Props) {
    const { lang, setLang } = useI18n();
    const LANGUAGE_LABELS: Record<LangCode, string> = {
        en: "English",
        es: "Español",
        // later:
        // de: "Deutsch",
        // fr: "Français",
    };

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [name, setName] = useState("");
    const [preferredLang, setPreferredLang] = useState<LangCode>("en");

    useEffect(() => {
        if (!isOpen) return;

        setLoading(true);
        setError(null);

        fetch("/api/user/profile")
            .then(async (res) => {
                if (!res.ok) {
                    const json = await res.json().catch(() => ({}));
                    throw new Error(json.error || "Failed to load profile");
                }
                return res.json();
            })
            .then((data) => {
                const user: UserProfile = data.user;
                setProfile(user);
                setName(user.name || "");
                const initLang =
                    (SUPPORTED_LANGS.includes(
                        user.preferredLanguage as LangCode
                    ) &&
                        (user.preferredLanguage as LangCode)) ||
                    "en";
                setPreferredLang(initLang);
            })
            .catch((err) => {
                console.error("Profile load error:", err);
                setError(err.message || "Failed to load profile");
            })
            .finally(() => setLoading(false));
    }, [isOpen]);

    const handleSave = async () => {
        if (!profile) return;
        setSaving(true);
        setError(null);

        try {
            const res = await fetch("/api/user/profile", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    preferredLanguage: preferredLang,
                }),
            });

            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(json.error || "Failed to save settings");
            }

            // keep i18n context in sync
            setLang(preferredLang);

            setProfile(json.user);
            onClose();
        } catch (err: any) {
            console.error("Profile save error:", err);
            setError(err.message || "Failed to save settings");
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/40 px-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[var(--bg-secondary)] shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                    <h2 className="text-[18px] font-medium text-textPrimary">
                        Settings
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/10"
                    >
                        <FiX className="h-5 w-5 text-textSecondary" />
                    </button>
                </div>

                {/* Body */}
                <div className="max-h-[60vh] overflow-y-auto px-6 py-4 space-y-4">
                    {loading ? (
                        <p className="text-sm text-textSecondary">Loading...</p>
                    ) : error ? (
                        <p className="text-sm text-red-300">{error}</p>
                    ) : (
                        <>
                            {/* Account section */}
                            <div>
                                <h3 className="my-2 ml-2 text-[15px] font-semibold tracking-wide text-textSecondary">
                                    Account
                                </h3>
                                <div className="space-y-2 rounded-xl bg-[var(--bg-third)] px-3 py-3">
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[14px] text-textSecondary">
                                            Email
                                        </label>
                                        <p className="truncate text-[14px] text-textPrimary/80">
                                            {profile?.email}
                                        </p>
                                    </div>

                                    <div className="flex flex-col gap-1 pt-2">
                                        <label
                                            htmlFor="settings-name"
                                            className="text-[14px] text-textSecondary"
                                        >
                                            Name
                                        </label>
                                        <input
                                            id="settings-name"
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="h-8 rounded-md border border-white/15 bg-[var(--bg-secondary)] px-2 text-[14px] text-textPrimary outline-none focus:border-white/40"
                                            placeholder="Your name"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Language section */}
                            <div className="mt-6 mb-4">
                                <h3 className="my-2 ml-2 text-[15px] font-semibold tracking-wide text-textSecondary">
                                    Interface language
                                </h3>
                                <div className="space-y-2 rounded-xl bg-[var(--bg-third)] px-3 py-3">
                                    <div className="flex flex-col gap-1">
                                        <label
                                            htmlFor="settings-language"
                                            className="text-[14px] text-textSecondary"
                                        >
                                            Language
                                        </label>
                                        <div className="relative">
                                            <select
                                                id="settings-language"
                                                value={preferredLang}
                                                onChange={(e) => setPreferredLang(e.target.value as LangCode)}
                                                className="h-8 w-full rounded-md border border-white/15 bg-[var(--bg-secondary)] px-2 appearance-none text-[14px] text-textPrimary outline-none focus:border-white/40"
                                            >
                                                {SUPPORTED_LANGS.map((code) => (
                                                    <option key={code} value={code}>
                                                        {LANGUAGE_LABELS[code] ?? code.toUpperCase()}
                                                    </option>
                                                ))}
                                            </select>
                                            <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
                                                <FiChevronDown size={16} className="text-textSecondary" />
                                            </div>
                                        </div>
                                    </div>
                                    <p className="ml-3 text-[12px] text-textSecondary">
                                        This controls the language of the interface. You can change
                                        it at any time.
                                    </p>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2 border-t border-white/10 px-6 py-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md px-3 py-1.5 text-[14px] text-textSecondary hover:bg-white/5"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving || loading}
                        className="rounded-md bg-[var(--blue)] px-3 py-1.5 text-[14px] font-medium text-white hover:bg-[var(--hover-blue)] disabled:opacity-60"
                    >
                        {saving ? "Saving..." : "Save changes"}
                    </button>
                </div>
            </div>
        </div>
    );
}
