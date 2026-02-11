// app/api/chat/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { chatWithOpenAI } from "@/lib/server/ai";
import { headers } from "next/headers";
import { UsageEventType, Provider } from "@prisma/client";
import { getCurrentUser } from "@/lib/server/auth";
import {
  getLatestSubscriptionForUser,
  getDailyChatCount,
  getFreeDailyLimit,
  getFreeOpenAIModelId,
  isPremiumStatus,
} from "@/lib/server/policy";

export const runtime = "nodejs";

type ChatRequestBody = {
  conversationId?: string | null;
  message: string;
  modelId?: string | null; // selected model (OpenAI for now)
  attachmentIds?: string[];
};

function getClientMeta(h: Headers) {
  const userAgent = h.get("user-agent") ?? undefined;

  const xff = h.get("x-forwarded-for");
  const ip =
    (xff ? xff.split(",")[0].trim() : undefined) ||
    h.get("x-real-ip") ||
    undefined;

  return { ip, userAgent };
}

export const POST = async (req: Request) => {
  try {
    const user = await getCurrentUser();
    const userId = user?.id ?? null;

    const body = (await req.json()) as ChatRequestBody;
    const { conversationId, message, modelId } = body;
    const attachmentIds = Array.isArray(body.attachmentIds) ? body.attachmentIds : [];

    const MAX_FILES = Number(process.env.MAX_FILES_PER_MESSAGE || 3);
    if (attachmentIds.length > MAX_FILES) {
      return NextResponse.json({ error: "MAX_FILES_EXCEEDED" }, { status: 400 });
    }

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const isGuest = !userId;

    // -----------------------------------------
    // Conversation resolution (guest + user)
    // -----------------------------------------
    let convId = conversationId ?? null;
    let conv: null | { id: string; userId: string | null; freeMessagesUsed: number } = null;

    if (convId) {
      conv = await prisma.conversation.findUnique({
        where: { id: convId },
        select: { id: true, userId: true, freeMessagesUsed: true },
      });

      // If conversation does not exist, treat as new
      if (!conv) {
        convId = null;
      } else {
        // Ownership rule:
        // - logged in: must belong to this user
        // - guest: must be a guest conversation (userId null)
        if (userId && conv.userId !== userId) {
          convId = null;
          conv = null;
        }
        if (!userId && conv?.userId !== null) {
          convId = null;
          conv = null;
        }
      }
    }

    // Create conversation if missing (needed for guest continuity)
    if (!convId) {
      const title = message.slice(0, 60) || "New conversation";
      conv = await prisma.conversation.create({
        data: { userId: userId ?? null, title },
        select: { id: true, userId: true, freeMessagesUsed: true },
      });
      convId = conv.id;
    }

    // -----------------------------
    // Guests cannot attach files
    // BUT still return conversationId
    // -----------------------------
    if (isGuest && attachmentIds.length) {
      return NextResponse.json(
        {
          requiresAuth: true,
          conversationId: convId,
          code: "AUTH_REQUIRED_FOR_ATTACHMENTS",
        },
        { status: 401 }
      );
    }

    // Subscription / premium detection (only for logged-in users)
    const latestSub = userId ? await getLatestSubscriptionForUser(userId) : null;
    const premium = userId && latestSub?.status ? isPremiumStatus(latestSub.status) : false;

    // Limited-mode rules for non-premium
    let freeLimit: number | null = null;
    let freeUsed: number | null = null;

    // Determine effective model
    let effectiveModelId: string | undefined;

    // Guest users: always force free/basic model
    if (!userId) {
      effectiveModelId = getFreeOpenAIModelId();
    } else if (!premium) {
      freeLimit = getFreeDailyLimit();
      freeUsed = await getDailyChatCount(userId);
      const remaining = Math.max(0, freeLimit - freeUsed);

      if (remaining <= 0) {
        return NextResponse.json(
          {
            error: `Daily free message limit reached (${freeLimit}/day). Please upgrade.`,
            code: "FREE_LIMIT",
            limit: freeLimit,
            used: freeUsed,
          },
          { status: 402 }
        );
      }

      // Free users are always forced to basic model
      effectiveModelId = getFreeOpenAIModelId();
    } else {
      // Premium users can select a model, but must be enabled in DB
      if (modelId) {
        const cfg = await prisma.providerConfig.findFirst({
          where: {
            provider: Provider.OPENAI,
            modelId,
            enabled: true,
          },
          select: { modelId: true },
        });

        if (!cfg) {
          return NextResponse.json(
            { error: "Selected model is not available.", code: "MODEL_NOT_AVAILABLE" },
            { status: 400 }
          );
        }

        effectiveModelId = cfg.modelId;
      } else {
        effectiveModelId = undefined; // let server default logic pick
      }
    }

    // -----------------------------
    // Guest: allow only 1 message
    // -----------------------------
    if (!userId) {
      const used = conv?.freeMessagesUsed ?? 0;
      if (used >= 1) {
        return NextResponse.json(
          { requiresAuth: true, conversationId: convId, code: "AUTH_REQUIRED" },
          { status: 401 }
        );
      }
      await prisma.conversation.update({
        where: { id: convId },
        data: { freeMessagesUsed: { increment: 1 } },
      });
    }

    // Save user message (we update model/provider after AI returns)
    const userMsg = await prisma.message.create({
      data: {
        conversationId: convId,
        role: "user",
        content: message,
        provider: "openai",
        model: "pending",
      },
    });

    const userMsgWithAttachments = await prisma.message.findUnique({
      where: { id: userMsg.id },
      select: {
        id: true,
        role: true,
        content: true,
        createdAt: true,
        attachments: { select: { id: true, filename: true, mimeType: true, sizeBytes: true } },
      },
    });

    // --- Associate uploaded files to this message/conversation (users only) ---
    if (userId && attachmentIds.length) {
      const files = await prisma.file.findMany({
        where: { id: { in: attachmentIds }, userId },
        select: { id: true, messageId: true },
      });

      if (files.length !== attachmentIds.length) {
        return NextResponse.json({ error: "FILE_NOT_FOUND" }, { status: 400 });
      }
      if (files.some((f) => f.messageId)) {
        return NextResponse.json({ error: "FILE_ALREADY_ATTACHED" }, { status: 400 });
      }

      await prisma.file.updateMany({
        where: { id: { in: attachmentIds }, userId, messageId: null },
        data: { conversationId: convId, messageId: userMsg.id },
      });
    }

    const history = await prisma.message.findMany({
      where: { conversationId: convId },
      orderBy: { createdAt: "asc" },
      select: { role: true, content: true },
    });

    const openAiMessages = history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    const aiResult = await chatWithOpenAI(openAiMessages, {
      forceModelId: effectiveModelId,
    });

    await prisma.message.update({
      where: { id: userMsg.id },
      data: { provider: aiResult.provider, model: aiResult.modelId },
    });

    const assistantMsg = await prisma.message.create({
      data: {
        conversationId: convId,
        role: "assistant",
        content: aiResult.content,
        provider: aiResult.provider,
        model: aiResult.modelId,
      },
    });

    const h = await headers(); // ✅ FIX: no await
    const { ip, userAgent } = getClientMeta(h);
    const now = new Date();

    // Usage logging for authenticated users only
    if (userId) {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { lastSeenAt: now },
        });

        await tx.usageLog.create({
          data: {
            userId,
            subscriptionId: premium ? latestSub?.id ?? null : null,
            eventType: UsageEventType.CHAT_MESSAGE_SENT,
            provider: aiResult.provider,
            model: aiResult.modelId,
            conversationId: convId,
            ip,
            userAgent,
            metadata: {
              userMessageId: userMsg.id,
              assistantMessageId: assistantMsg.id,
              isPremium: premium,
              subscriptionStatus: latestSub?.status ?? null,
              plan: latestSub?.plan ?? null,

              requestedModelId: modelId ?? null,
              effectiveModelId: aiResult.modelId,
              freeDailyLimit: freeLimit,
              freeDailyUsedBeforeThisRequest: freeUsed,
            },
          },
        });
      });
    }

    return NextResponse.json(
      {
        conversationId: convId,
        requiresAuth: false,
        messages: [
          userMsgWithAttachments ?? {
            id: userMsg.id,
            role: "user",
            content: message,
            createdAt: userMsg.createdAt,
            attachments: [],
          },
          {
            id: assistantMsg.id,
            role: assistantMsg.role,
            content: assistantMsg.content,
            createdAt: assistantMsg.createdAt,
          },
        ],
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Chat API error:", err);
    return NextResponse.json(
      { error: "Something went wrong while processing the chat." },
      { status: 500 }
    );
  }
};
