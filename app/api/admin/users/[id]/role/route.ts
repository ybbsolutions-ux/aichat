import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";
import { AffectedEntityType, Role, UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.res;

  const { id } = await ctx.params;

  // body: { role: "USER" | "ADMIN" }
  const body = await req.json().catch(() => ({}));
  const role = body.role as Role;

  if (role !== Role.USER && role !== Role.ADMIN) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  // safety: don't let admin remove their own admin role
  if (id === guard.admin.id && role !== Role.ADMIN) {
    return NextResponse.json(
      { error: "You cannot remove your own admin role." },
      { status: 400 }
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { role },
        select: {
          id: true,
          email: true,
          role: true,
          isBlocked: true,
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
          eventType: UsageEventType.ADMIN_ROLE_CHANGED,
          affectedEntityType: AffectedEntityType.USER,
          affectedEntityId: updated.id,
          metadata: { email: updated.email, newRole: updated.role },
        },
      });

      return updated;
    });

    return NextResponse.json({ user: result }, { status: 200 });
  } catch (err) {
    console.error("Admin change role error:", err);
    return NextResponse.json({ error: "Failed to update role." }, { status: 500 });
  }
}
