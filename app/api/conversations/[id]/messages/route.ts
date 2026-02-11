// app/api/conversations/[id]/messages/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
// import { getUserIdFromRequest } from "@/lib/server/auth";
import { withUserAuthRoute } from "@/lib/server/auth-wrappers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export const GET = withUserAuthRoute<RouteContext>(async ({ user, context }) => {
  try {

    // params is a Promise in Next 16 — await it
    const { id } = await context.params;
    const conversationId = id;

    console.log("[API] /messages param id:", conversationId);

    // Single query: only messages for THIS conversation
    // and only if the conversation belongs to this user.
    const messages = await prisma.message.findMany({
      where: {
        conversationId,          // from params
        conversation: {
          userId: user.id,                // ownership check
        },
      },
      orderBy: {
        createdAt: "asc",
      },
      select: {
        id: true,
        role: true,
        content: true,
        createdAt: true,
        attachments: {
          select: { id: true, filename: true, mimeType: true, sizeBytes: true },
        }
      },
    });

    console.log(
      "[API] Messages for conversation",
      conversationId,
      "count:",
      messages.length
    );

    return NextResponse.json({ messages }, { status: 200 });
  } catch (err) {
    console.error(
      `GET /api/conversations/[id]/messages error:`,
      err
    );
    return NextResponse.json(
      { error: "Failed to load messages" },
      { status: 500 }
    );
  }
});
