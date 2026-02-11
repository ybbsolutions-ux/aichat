import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";

export const runtime = "nodejs";

export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.res;

  const models = await prisma.providerConfig.findMany({
    orderBy: [{ provider: "asc" }, { sortOrder: "asc" }, { displayName: "asc" }],
    select: {
      id: true,
      provider: true,
      modelId: true,
      displayName: true,
      enabled: true,
      sortOrder: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ models }, { status: 200 });
}
