import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";

export const runtime = "nodejs";

/**
 * Creates an empty guest conversation so we have a stable conversationId
 * before authentication (e.g., email magic link flow from the auth dialog).
 *
 * This does NOT affect authenticated users or existing conversation history.
 */
export async function POST() {
  try {
    const conv = await prisma.conversation.create({
      data: {
        userId: null,
        title: null,
        freeMessagesUsed: 0,
      },
      select: { id: true },
    });

    return NextResponse.json({ conversationId: conv.id }, { status: 200 });
  } catch (err) {
    console.error("[api/conversations/guest] error:", err);
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
