// components/chat/ChatMessages.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import type { Message } from "@/types/chat";
import MessageBubble from "./MessageBubble";
import { FiChevronDown } from "react-icons/fi";

interface Props {
  messages: Message[];
  isInitialLoading?: boolean; // optional: first load
  isStreaming?: boolean;      // optional: assistant is responding
}

export default function ChatMessages({
  messages,
  isInitialLoading = false,
  isStreaming = false,
}: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
  };

  // Auto-scroll only when user is near the bottom
  useEffect(() => {
    if (isAtBottom) {
      scrollToBottom(messages.length <= 1 ? "auto" : "smooth");
    }
  }, [messages.length, isStreaming, isAtBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsAtBottom(distanceFromBottom < 40); // 40px threshold
  };

  return (
    <div className="relative h-full">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto overflow-x-hidden bg-[var(--bg-primary)] px-3 pb-4 pt-4 sm:pr-6 sm:pl-10"
      >
        {/* Inner column is the chat area (like ChatGPT) */}
        <div className="mx-auto flex max-w-[53rem] flex-col gap-4 overflow-x-hidden">
          {/* Initial loading state */}
          {isInitialLoading && messages.length === 0 && (
            <div className="mt-10 flex flex-col items-center gap-3 text-sm text-textSecondary">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white" />
              <p>Loading your conversation…</p>
            </div>
          )}

          {/* Empty state */}
          {!isInitialLoading && messages.length === 0 && (
            <div className="mt-10 rounded-2xl border border-dashed border-white/10 bg-white/5 px-5 py-6 text-center text-sm text-textSecondary">
              <p className="mb-1 text-[15px] text-textPrimary">
                Start a new conversation
              </p>
              <p className="text-[13px] text-textSecondary">
                Ask a question or paste some code — I'll respond right here.
              </p>
            </div>
          )}

          {/* Normal messages */}
          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}

          {/* Streaming indicator at the bottom */}
          {isStreaming && (
            <div className="flex justify-start">
              <div className="mt-1 ml-11px inline-flex items-center gap-1 rounded-full bg-white/5 px-3 py-1 text-[12px] text-textSecondary">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--blue)]" />
                <span>Thinking…</span>
              </div>
            </div>
          )}

          {/* Anchor for scroll-to-bottom */}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* "Jump to latest" button - positioned absolutely over the scroll area */}
      {!isAtBottom && messages.length > 0 && (
        <button
          type="button"
          onClick={() => scrollToBottom("smooth")}
          className="
            absolute
            bottom-4
            left-1/2
            -translate-x-1/2
            z-20
            flex
            h-9
            w-9
            items-center
            justify-center
            rounded-full
            border border-white/30
            bg-[var(--bg-secondary)]/95
            shadow-lg
            hover:bg-[var(--bg-third)]
          "
          aria-label="Jump to latest"
        >
          <FiChevronDown className="h-5 w-5 text-white/80" />
        </button>
      )}
    </div>
  );
}