// components/chat/MessageBubble.tsx
"use client";
import { useState } from "react";
import type { Message } from "@/types/chat";
import { FiUser, FiCpu, FiCopy, FiCheck } from "react-icons/fi";
import ChatMarkdown from "./ChatMarkdown";

interface Props {
  message: Message;
}

export default function MessageBubble({ message }: Props) {
  const [copied, setCopied] = useState(false);
  const [dlError, setDlError] = useState<string>("");
  const isUser = message.role === "user";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const downloadFile = async (fileId: string) => {
    try {
      setDlError("");
      const res = await fetch(`/api/files/${fileId}/download`, {
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "DOWNLOAD_FAILED");

      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (e: any) {
      console.error("Download failed:", e);
      setDlError(e?.message || "Download failed");
      setTimeout(() => setDlError(""), 2500);
    }
  };

  return (
    <div
      className={`group flex w-full text-sm text-textPrimary ${
        isUser ? "justify-end mt-16" : "justify-start mt-2"
      }`}
    >
      <div
        className={`flex items-start gap-3 min-w-0 ${
          isUser ? "flex-row-reverse max-w-[80%]" : "flex-row"
        }`}
      >
        {/* Avatar */}
        <div className="mt-0 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-white/[0.08]">
          {isUser ? (
            <FiUser className="h-5 w-5 text-textPrimary" />
          ) : (
            <FiCpu className="h-5 w-5 text-[var(--hover-blue)]" />
          )}
        </div>

        {/* Content + attachments + actions */}
        <div className="flex flex-col gap-2 min-w-0">
          {/* Bubble */}
          <div
            className={`
              w-fit rounded-lg px-2 sm:px-4 leading-relaxed min-w-0 overflow-hidden
              ${isUser ? "bg-white/[0.03] ml-11 py-1" : "bg-white/[0.02] mr-11 py-3"}
            `}
          >
            <div className="whitespace-pre-wrap break-words text-[16px] text-textPrimary overflow-hidden">
              {isUser ? message.content : <ChatMarkdown content={message.content} />}
            </div>

            {/* Attachments (inside bubble, below text) */}
            {message.attachments?.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {message.attachments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void downloadFile(a.id)}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-textPrimary hover:bg-white/10"
                    title="Download"
                  >
                    {a.filename}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Small download error message */}
            {dlError ? (
              <div className="mt-2 text-[12px] text-red-200">{dlError}</div>
            ) : null}
          </div>

          {/* Action Buttons */}
          <div
            className={`flex items-center gap-1 transition-opacity ${
              isUser ? "justify-end mr-0" : "justify-start"
            }`}
          >
            <button
              onClick={handleCopy}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-transparent text-white transition-colors hover:bg-white/5"
              aria-label="Copy message"
              title="Copy"
            >
              {copied ? <FiCheck className="h-4 w-4" /> : <FiCopy className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
