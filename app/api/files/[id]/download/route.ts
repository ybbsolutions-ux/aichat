// app/api/files/[id]/download/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { getUserIdFromRequest } from "@/lib/server/auth";
import { presignedDownloadUrl } from "@/lib/server/storage/s3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await getUserIdFromRequest();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await ctx.params;

  const file = await prisma.file.findFirst({
    where: { id, userId },
    select: { storageKey: true },
  });
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const url = await presignedDownloadUrl(file.storageKey, 120);
  return NextResponse.json({ url, expiresIn: 120 }, { status: 200 });
}
