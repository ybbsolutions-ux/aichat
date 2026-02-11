import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";
import { AffectedEntityType, UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.res;

  const { id } = await ctx.params;

  // body: { isBlocked: boolean }
  const body = await req.json().catch(() => ({}));
  const isBlocked = Boolean(body.isBlocked);

  // safety: don't allow an admin to block themselves
  if (id === guard.admin.id) {
    return NextResponse.json({ error: "You cannot block yourself." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { isBlocked },
        select: {
          id: true,
          email: true,
          isBlocked: true,
          role: true,
          preferredLanguage: true,
          createdAt: true,
          lastLoginAt: true,
          lastSeenAt: true,
        },
      });

      await tx.usageLog.create({
        data: {
          adminId: guard.admin.id,
          userId: updated.id,
          eventType: isBlocked
            ? UsageEventType.ADMIN_USER_BLOCKED
            : UsageEventType.ADMIN_USER_UNBLOCKED,
          affectedEntityType: AffectedEntityType.USER,
          affectedEntityId: updated.id,
          metadata: { email: updated.email, isBlocked },
        },
      });

      return updated;
    });

    return NextResponse.json({ user: result }, { status: 200 });
  } catch (err) {
    console.error("Admin block user error:", err);
    return NextResponse.json({ error: "Failed to update user." }, { status: 500 });
  }
}
