import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";
import { AffectedEntityType, UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.res;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));

  // body: { enabled: boolean }
  if (typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "enabled must be boolean" }, { status: 400 });
  }

  const enabled = body.enabled as boolean;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const cfg = await tx.providerConfig.update({
        where: { id },
        data: { enabled },
        select: {
          id: true,
          provider: true,
          modelId: true,
          displayName: true,
          enabled: true,
        },
      });

      await tx.usageLog.create({
        data: {
          adminId: guard.admin.id,
          eventType: enabled ? UsageEventType.MODEL_ENABLED : UsageEventType.MODEL_DISABLED,
          affectedEntityType: AffectedEntityType.PROVIDER_CONFIG,
          affectedEntityId: cfg.id,
          metadata: {
            provider: cfg.provider,
            modelId: cfg.modelId,
            displayName: cfg.displayName,
            enabled: cfg.enabled,
          },
        },
      });

      return cfg;
    });

    return NextResponse.json({ model: updated }, { status: 200 });
  } catch (err) {
    console.error("Update ProviderConfig error:", err);
    return NextResponse.json({ error: "Failed to update model." }, { status: 500 });
  }
}
