"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FiPaperclip, FiSend, FiX } from "react-icons/fi";

type ChatInputProps = {
  onSend: (text: string, attachmentIds?: string[]) => void;
  isSending: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onUpgrade?: () => void;

  // ✅ NEW
  allowAttachments?: boolean;
};

type UploadItem = {
  id: string;
  filename: string;
  sizeBytes: number;
};

export default function ChatInput({
  onSend,
  isSending,
  disabled = false,
  disabledReason,
  onUpgrade,
  allowAttachments = true,
}: ChatInputProps) {
  const [text, setText] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canSend = useMemo(() => {
    if (disabled) return false;
    if (isSending) return false;
    return text.trim().length > 0;
  }, [disabled, isSending, text]);

  function handleSubmit() {
    if (!canSend) return;

    // ✅ If attachments not allowed, force empty
    const attachmentIds = allowAttachments ? uploads.map((u) => u.id) : [];

    onSend(text, attachmentIds);
    setText("");
    setUploads([]);
  }

  async function uploadFiles(files: FileList) {
    // Safety: if disabled by parent or attachments disallowed, do nothing
    if (disabled || !allowAttachments) return;

    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;

    try {
      // Your current upload logic (kept)
      const form = new FormData();
      fileArr.forEach((f) => form.append("files", f));

      const res = await fetch("/api/files/upload", {
        method: "POST",
        body: form,
        credentials: "include",
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Upload failed");

      const newUploads: UploadItem[] = (data.files || []).map((f: any) => ({
        id: f.id,
        filename: f.filename,
        sizeBytes: f.sizeBytes,
      }));

      setUploads((prev) => [...prev, ...newUploads]);
    } catch (e: any) {
      alert(e?.message || "Upload failed");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removeUpload(id: string) {
    setUploads((prev) => prev.filter((u) => u.id !== id));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSend, text, uploads, disabled, isSending]);

  return (
    <div className="w-full px-3 sm:px-6 pb-4">
      {disabled && disabledReason ? (
        <div className="mb-2 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-textSecondary">
          <div className="flex items-center justify-between gap-3">
            <span className="line-clamp-2">{disabledReason}</span>
            {onUpgrade ? (
              <button
                type="button"
                onClick={onUpgrade}
                className="rounded-md border border-white/10 px-3 py-1.5 text-sm text-textPrimary hover:bg-white/[0.06]"
              >
                Upgrade
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* attachments list (only if allowed) */}
      {allowAttachments && uploads.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {uploads.map((u) => (
            <div
              key={u.id}
              className="flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-3 py-1.5 text-sm text-textSecondary"
            >
              <span className="max-w-[220px] truncate">{u.filename}</span>
              <button
                type="button"
                onClick={() => removeUpload(u.id)}
                className="rounded-md p-1 hover:bg-white/[0.06]"
                aria-label="Remove file"
              >
                <FiX className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2 rounded-xl border border-white/10 bg-[var(--bg-secondary)] px-3 py-2">
        {/* ✅ hide attach button for guests */}
        {allowAttachments && (
          <>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-textSecondary hover:bg-white/[0.06]"
              disabled={disabled || isSending}
              aria-label="Attach file"
            >
              <FiPaperclip className="h-5 w-5" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void uploadFiles(e.target.files);
              }}
            />
          </>
        )}

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={disabled ? "Subscription required" : "Type a message..."}
          className="min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-textPrimary outline-none placeholder:text-textSecondary"
          disabled={disabled || isSending}
          rows={1}
        />

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSend}
          className={`flex h-10 w-10 items-center justify-center rounded-lg ${canSend ? "bg-white/[0.08] hover:bg-white/[0.12]" : "opacity-50"
            }`}
          aria-label="Send"
        >
          <FiSend className="h-5 w-5 text-textPrimary" />
        </button>
      </div>

      <div className="mt-2 px-1 text-[11px] text-textSecondary">
        Press Ctrl+Enter to send
      </div>
    </div>
  );
}
