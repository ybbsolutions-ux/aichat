// app/api/conversations/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
// import { getUserIdFromRequest } from "@/lib/server/auth";
import { withUserAuth } from "@/lib/server/auth-wrappers";

export const runtime = "nodejs";

export const GET = withUserAuth(async ({ user }) => {
  try {

    const conversations = await prisma.conversation.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ conversations }, { status: 200 });
  } catch (err) {
    console.error("GET /api/conversations error:", err);
    return NextResponse.json(
      { error: "Failed to load conversations" },
      { status: 500 }
    );
  }
});
