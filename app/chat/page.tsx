// app/chat/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import ChatSidebar from "@/components/chat/ChatSidebar";
import ChatHeader from "@/components/chat/ChatHeader";
import ChatMessages from "@/components/chat/ChatMessages";
import ChatInput from "@/components/chat/ChatInput";
import type { Message } from "@/types/chat";
import { useMe } from "@/context/MeContext";
import AuthModal from "./AuthModal";

type ConversationSummary = {
  id: string;
  title: string;
  createdAt: string;
};

export default function ChatPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { me, refresh } = useMe();

  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAuthModalForced, setIsAuthModalForced] = useState(false);

  // Fix mobile viewport height
  useEffect(() => {
    const setVH = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty("--vh", `${vh}px`);
    };
    setVH();
    window.addEventListener("resize", setVH);
    window.addEventListener("orientationchange", setVH);
    return () => {
      window.removeEventListener("resize", setVH);
      window.removeEventListener("orientationchange", setVH);
    };
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("chat:selectedModelId");
    if (saved) setSelectedModelId(saved);
  }, []);

  useEffect(() => {
    if (selectedModelId) localStorage.setItem("chat:selectedModelId", selectedModelId);
  }, [selectedModelId]);

  // -------- Auth / gating --------
  const isLoadingMe = me === null;
  const isAuthed = me?.isAuthenticated === true;
  const isBlocked = isAuthed ? me.user.isBlocked : false;

  // Logged-in users can view history (even if not premium)
  const canViewChat = isAuthed && !isBlocked;

  const hasPremium = isAuthed ? (me as any).hasPremium === true : false;
  const dailyRemaining = isAuthed ? (me as any).dailyRemaining ?? 0 : 0;

  // ✅ Guests CAN chat (backend enforces 1-message limit per conversation)
  const canChat = !isAuthed ? true : !isBlocked && (hasPremium || dailyRemaining > 0);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Open auth modal if landing/CTA requested it: /chat?auth=1
  useEffect(() => {
    const wantAuth = searchParams.get("auth") === "1";
    if (wantAuth) {
      setIsAuthModalOpen(true);
      setIsAuthModalForced(false);
    }
  }, [searchParams]);

  // Close modal automatically once authenticated
  useEffect(() => {
    if (isAuthed && isAuthModalOpen) {
      setIsAuthModalOpen(false);
      setIsAuthModalForced(false);
    }
  }, [isAuthed, isAuthModalOpen]);

  async function goToCheckout(plan: "MONTHLY" | "QUARTERLY" = "MONTHLY") {
    const res = await fetch("/api/stripe/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    const data = await res.json();
    if (data?.url) window.location.href = data.url;
  }

  async function fetchAndSetMessages(conversationId: string) {
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages`, {
        credentials: "include",
      });
      const data = await res.json();

      if (!res.ok) {
        console.error("Failed to load messages:", data.error || data);
        return;
      }
      const serverMessages: Message[] = (data.messages || []).map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: new Date(m.createdAt),
        attachments: (m.attachments || []).map((a: any) => ({
          id: a.id,
          filename: a.filename,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
        })),
      }));

      setMessages(serverMessages);
    } catch (err) {
      console.error("Error loading messages:", err);
    }
  }

  // Initial load:
  // - if URL has conversationId => load it (guest or authed)
  // - else if authed => load conversations list
  useEffect(() => {
    const urlConversationId = searchParams.get("conversationId");

    async function load() {
      try {
        if (urlConversationId) {
          setConversationId(urlConversationId);
          await fetchAndSetMessages(urlConversationId);
          return;
        }

        if (!canViewChat) {
          // guest with no conversation yet
          setConversationId(null);
          setMessages([]);
          setConversations([]);
          return;
        }

        const res = await fetch("/api/conversations", { credentials: "include" });
        const data = await res.json();
        if (!res.ok) {
          console.error("Failed to load conversations:", data.error);
          return;
        }

        const convList: ConversationSummary[] = data.conversations || [];
        setConversations(convList);

        if (convList.length > 0) {
          const firstId = convList[0].id;
          setConversationId(firstId);
          await fetchAndSetMessages(firstId);
        } else {
          setConversationId(null);
          setMessages([]);
        }
      } catch (err) {
        console.error("Error loading initial data:", err);
      }
    }

    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewChat, searchParams]);

  async function handleSelectConversation(id: string) {
    if (id === conversationId) return;
    setConversationId(id);
    await fetchAndSetMessages(id);
  }

  function handleNewChat() {
    // ✅ Only enforce checkout for LOGGED-IN users (guests can start new chat)
    if (isAuthed && !canChat) {
      void goToCheckout("MONTHLY");
      return;
    }
    setConversationId(null);
    setMessages([]);
    // keep URL clean
    router.replace("/chat");
  }

  async function sendMessage(text: string, attachmentIds: string[] = []) {
    // Preserve subscription gating for authenticated users only.
    if (isAuthed && !canChat) {
      void goToCheckout("MONTHLY");
      return;
    }

    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);

    // ✅ Guests cannot attach files (backend blocks it), so force empty
    const safeAttachmentIds = isAuthed ? attachmentIds : [];

    const tempId = `temp-${Date.now()}`;
    const optimisticUser: Message = {
      id: tempId,
      role: "user",
      content: trimmed,
      createdAt: new Date(),
      attachments: safeAttachmentIds.map((id) => ({
        id,
        filename: "Uploading...",
        mimeType: "",
        sizeBytes: 0,
      })),
    };

    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          conversationId,
          message: trimmed,
          modelId: selectedModelId,
          attachmentIds: safeAttachmentIds,
        }),
      });

      const data = await res.json();

      // Guest auth gating: backend signals auth required
      if (data?.requiresAuth === true || res.status === 401) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));

        if (data?.conversationId && data.conversationId !== conversationId) {
          setConversationId(data.conversationId);
          router.replace(`/chat?conversationId=${encodeURIComponent(data.conversationId)}`);
        }

        setIsAuthModalOpen(true);
        setIsAuthModalForced(true);
        return;
      }

      if (res.status === 403) {
        await refresh();
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        return;
      }

      if (res.status === 402) {
        await refresh();
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        return;
      }

      if (!res.ok) {
        console.error("Chat error:", data.error || res.statusText);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempId),
          optimisticUser,
          {
            id: `error-${Date.now()}`,
            role: "assistant",
            content: "Sorry, something went wrong while contacting the AI. Please try again.",
            createdAt: new Date(),
          },
        ]);
        return;
      }

      if (data.conversationId && data.conversationId !== conversationId) {
        setConversationId(data.conversationId);
        router.replace(`/chat?conversationId=${encodeURIComponent(data.conversationId)}`);

        // optional: keep local conversations updated (only matters for authed UI)
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === data.conversationId);
          if (exists) return prev;
          return [
            {
              id: data.conversationId,
              title: trimmed.slice(0, 60) || "New conversation",
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      }

      const serverMessages: Message[] = data.messages.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: new Date(m.createdAt),
        attachments: (m.attachments || []).map((a: any) => ({
          id: a.id,
          filename: a.filename,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
        })),
      }));

      setMessages((prev) => [...prev.filter((m) => m.id !== tempId), ...serverMessages]);
    } catch (err) {
      console.error("Chat request failed:", err);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: "Network error while contacting the AI. Please check your connection and try again.",
          createdAt: new Date(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  async function renameConversation(id: string, title: string) {
    const res = await fetch(`/api/conversations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Rename failed");

    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: data.conversation.title } : c))
    );
  }

  async function deleteConversation(id: string) {
    const res = await fetch(`/api/conversations/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Delete failed");

    setConversations((prev) => prev.filter((c) => c.id !== id));

    if (conversationId === id) {
      const remaining = conversations.filter((c) => c.id !== id);
      if (remaining.length > 0) {
        const nextId = remaining[0].id;
        setConversationId(nextId);
        await fetchAndSetMessages(nextId);
      } else {
        setConversationId(null);
        setMessages([]);
        router.replace("/chat");
      }
    }
  }

  const activeConversation = conversations.find((c) => c.id === conversationId);
  const headerTitle = activeConversation?.title || "New conversation";
  const isNewChat = messages.length === 0 && !isStreaming;

  const lockReason = useMemo(() => {
    if (!isAuthed) return "";
    if (isBlocked) return "Your account is blocked.";
    if (!hasPremium && dailyRemaining === 0) return "Daily free message limit reached. Upgrade to continue.";
    return "";
  }, [isAuthed, isBlocked, hasPremium, dailyRemaining]);

  if (isLoadingMe) {
    return (
      <div className="flex items-center justify-center" style={{ height: "calc(var(--vh, 1vh) * 100)" }}>
        Loading…
      </div>
    );
  }

  if (isAuthed && isBlocked) {
    return (
      <div className="flex items-center justify-center px-6 text-center" style={{ height: "calc(var(--vh, 1vh) * 100)" }}>
        Your account is blocked. Please contact support.
      </div>
    );
  }

  return (
    <div className="flex w-full overflow-hidden bg-[var(--bg-primary)] text-textPrimary" style={{ height: "calc(var(--vh, 1vh) * 100)" }}>
      <AuthModal
        open={isAuthModalOpen}
        forced={isAuthModalForced}
        conversationId={conversationId}
        onClose={() => {
          if (isAuthModalForced) return;
          setIsAuthModalOpen(false);
        }}
        onConversationId={(id) => {
          setConversationId(id);
          router.replace(`/chat?conversationId=${encodeURIComponent(id)}`);
        }}
      />

      <ChatSidebar
        conversations={conversations}
        selectedId={conversationId}
        onSelect={(id) => {
          handleSelectConversation(id);
          setIsSidebarOpen(false);
        }}
        onNewChat={() => {
          handleNewChat();
          setIsSidebarOpen(false);
        }}
        onRename={renameConversation}
        onDelete={deleteConversation}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        // ✅ NEW: guest Sign In button opens AuthModal
        onOpenAuth={() => {
          setIsAuthModalOpen(true);
          setIsAuthModalForced(false);
          setIsSidebarOpen(false);
        }}
        // ✅ NEW: after logout, land on /chat and clear UI
        onAfterLogout={() => {
          setConversationId(null);
          setMessages([]);
          setConversations([]);
          router.replace("/chat");
        }}
      />

      <main className="flex flex-1 flex-col overflow-hidden">
        <ChatHeader
          title={headerTitle}
          onMenuClick={() => setIsSidebarOpen(true)}
          conversationId={conversationId}
          onRename={renameConversation}
          onDelete={deleteConversation}
          selectedModelId={selectedModelId}
          onChangeModel={setSelectedModelId}
          isPremium={hasPremium}
        />

        {isNewChat ? (
          <div className="flex flex-1 flex-col items-center justify-center px-3 sm:px-6">
            <p className="mb-4 text-center text-[25px] text-textSecondary">
              Ask anything to start a new conversation.
            </p>

            <div className="w-full max-w-3xl">
              <ChatInput
                onSend={sendMessage}
                isSending={isSending}
                disabled={!canChat}
                disabledReason={lockReason}
                onUpgrade={() => router.push(`/pricing?from=${encodeURIComponent(pathname)}`)}
                // ✅ NEW: guests cannot attach files
                allowAttachments={isAuthed}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-hidden">
              <ChatMessages messages={messages} isInitialLoading={false} isStreaming={isSending} />
            </div>

            <div className="flex-shrink-0">
              <ChatInput
                onSend={sendMessage}
                isSending={isSending}
                disabled={!canChat}
                disabledReason={lockReason}
                onUpgrade={() => router.push(`/pricing?from=${encodeURIComponent(pathname)}`)}
                allowAttachments={isAuthed}
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
