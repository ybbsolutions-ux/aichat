// components/chat/ChatHeader.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { FiMenu, FiMoreHorizontal, FiEdit2, FiTrash2 } from "react-icons/fi";
import ModelSelector from "@/components/chat/ModelSelector";

type ChatHeaderProps = {
  title: string;
  onMenuClick?: () => void;

  conversationId: string | null;

  onRename: (id: string, nextTitle: string) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;

  selectedModelId: string | null;
  onChangeModel: (modelId: string) => void;
  isPremium: boolean;
};

export default function ChatHeader({
  title,
  onMenuClick,
  conversationId,
  onRename,
  onDelete,
  selectedModelId,
  onChangeModel,
  isPremium,
}: ChatHeaderProps) {
  const canManage = !!conversationId;

  const [open, setOpen] = useState(false);

  // inline rename (like sidebar)
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(title);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const renameWrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // keep input synced when title / conversation changes
  useEffect(() => {
    setRenameValue(title);
    setIsRenaming(false);
    setOpen(false);
  }, [title, conversationId]);

  // focus when entering rename mode
  useEffect(() => {
    if (isRenaming) setTimeout(() => inputRef.current?.focus(), 0);
  }, [isRenaming]);

  // close header menu on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const startRename = () => {
    if (!conversationId) return;
    setOpen(false);
    setIsRenaming(true);
    setRenameValue(title);
  };

  // const commitRename = async () => {
  //   if (!conversationId) return;
  //   const next = renameValue.trim();
  //   if (!next) return; // keep renaming if empty
  //   await onRename(conversationId, next);
  //   setIsRenaming(false);
  // };

  const handleDelete = async () => {
    if (!conversationId) return;
    setOpen(false);
    const ok = window.confirm("Delete this conversation? This cannot be undone.");
    if (!ok) return;
    await onDelete(conversationId);
  };

  const cancelRenameRef = useRef(false);
  const committingRef = useRef(false);

  const commitRename = async () => {
    if (!conversationId) return;
    if (committingRef.current) return;

    const next = renameValue.trim();

    // empty => exit (no rename)
    if (!next) {
      setIsRenaming(false);
      setRenameValue(title);
      return;
    }

    // unchanged => exit
    if (next === title.trim()) {
      setIsRenaming(false);
      return;
    }

    committingRef.current = true;
    try {
      await onRename(conversationId, next);
      setIsRenaming(false);
    } finally {
      committingRef.current = false;
    }
  };

  return (
    <header className="relative flex h-13 items-center border-b border-white/[0.08] bg-[var(--bg-primary)] px-4">
      {onMenuClick && (
        <button
          onClick={onMenuClick}
          className="absolute left-4 flex-shrink-0 rounded-md p-1.5 text-textPrimary hover:bg-white/[0.06] md:hidden z-10"
          aria-label="Open menu"
        >
          <FiMenu className="h-5 w-5" />
        </button>
      )}

      <div className="flex w-full md:max-w-3xl flex-1 items-center justify-between gap-3 mx-auto">
        {/* Title + actions */}
        <div className="flex flex-1 min-w-0 items-center gap-2">
          {isRenaming ? (
            <div ref={renameWrapRef} className="flex-1 min-w-0">
              <input
                ref={inputRef}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="w-full rounded-md border border-white/10 bg-transparent px-2 py-1 text-sm text-textPrimary outline-none"
                onBlur={async () => {
                  if (cancelRenameRef.current) {
                    cancelRenameRef.current = false;
                    return;
                  }
                  try {
                    await commitRename();
                  } catch (err: any) {
                    alert(err?.message || "Rename failed");
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }
                }}
                onKeyDown={async (e) => {
                  if (e.key === "Escape") {
                    cancelRenameRef.current = true;
                    setIsRenaming(false);
                    setRenameValue(title);
                    return;
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    try {
                      await commitRename();
                    } catch (err: any) {
                      alert(err?.message || "Rename failed");
                    }
                  }
                }}
              />
            </div>
          ) : (
            <h1 className="truncate text-lg font-medium text-textPrimary pl-10 md:pl-0">
              {title}
            </h1>
          )}

          {/* "..." menu */}
          {!isRenaming && (
            <div className="relative flex-shrink-0" ref={menuRef}>
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                disabled={!canManage}
                className={`rounded-md p-1.5 hover:bg-white/[0.06] transition ${canManage ? "text-textSecondary" : "text-textSecondary/40 cursor-not-allowed"
                  }`}
                aria-label="Conversation actions"
              >
                <FiMoreHorizontal className="h-5 w-5" />
              </button>

              {open && canManage && (
                <div className="absolute left-0 top-[110%] z-50 w-40 rounded-lg border border-white/10 bg-[var(--bg-secondary)] shadow-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={startRename}
                    className="flex w-full items-center gap-2 px-3 py-2 text-[14px] text-textPrimary hover:bg-white/5"
                  >
                    <FiEdit2 className="h-4 w-4" />
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="flex w-full items-center gap-2 px-3 py-2 text-[14px] text-red-300 hover:bg-red-500/10"
                  >
                    <FiTrash2 className="h-4 w-4" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end flex-shrink-0">
          <ModelSelector value={selectedModelId} onChange={onChangeModel} isPremium={isPremium} />
        </div>
      </div>
    </header>
  );
}
