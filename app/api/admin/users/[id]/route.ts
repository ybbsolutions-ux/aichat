import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";

export const runtime = "nodejs";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
    const guard = await requireAdminApi();
    if (!guard.ok) return guard.res;

    const { id } = await ctx.params;

    const [user, convCount, msgCount, topModels] = await prisma.$transaction([
        prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                isBlocked: true,
                preferredLanguage: true,
                createdAt: true,
                lastLoginAt: true,
                lastSeenAt: true,
            },
        }),
        prisma.conversation.count({ where: { userId: id } }),
        prisma.message.count({ where: { conversation: { userId: id } } }),
        prisma.message.groupBy({
            by: ["provider", "model"],
            where: { conversation: { userId: id } },
            _count: { id: true },                 // count rows via id
            orderBy: { _count: { id: "desc" } },  // order by that count
            take: 5,
        }),
    ]);

    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return NextResponse.json(
        { user, stats: { convCount, msgCount, topModels } },
        { status: 200 }
    );
}
