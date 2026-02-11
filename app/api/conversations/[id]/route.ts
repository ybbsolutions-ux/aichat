// app/api/conversations/[id]/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
// import { getUserIdFromRequest } from "@/lib/server/auth";
import { withUserAuthRoute } from "@/lib/server/auth-wrappers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

// NOTE: In your project Next params are Promise-based, so keep consistent
type RouteContext = {
  params: Promise<{ id: string }>;
};

export const PATCH = withUserAuthRoute<RouteContext>(async ({ req, user, context }) => {
  try {

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const title = typeof body?.title === "string" ? body.title.trim() : "";

    if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });

    // Ownership check
    const conv = await prisma.conversation.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!conv) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const updated = await prisma.conversation.update({
      where: { id },
      data: { title: title.slice(0, 120) },
      select: { id: true, title: true, createdAt: true },
    });

    return NextResponse.json({ conversation: updated }, { status: 200 });
  } catch (err) {
    console.error("PATCH /api/conversations/[id] error:", err);
    return NextResponse.json({ error: "Failed to rename conversation" }, { status: 500 });
  }
});

export const DELETE = withUserAuthRoute<RouteContext>(async ({ user, context }) => {
  try {

    const { id } = await context.params;

    // Ownership check
    const conv = await prisma.conversation.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!conv) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Safe delete (works even if you don’t have cascading FK rules)
    await prisma.$transaction(async (tx) => {
      await tx.message.deleteMany({ where: { conversationId: id } });
      await tx.usageLog.deleteMany({ where: { conversationId: id } }); // optional
      await tx.conversation.delete({ where: { id } });
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error("DELETE /api/conversations/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete conversation" }, { status: 500 });
  }
});
