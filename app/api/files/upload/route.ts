import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { getUserIdFromRequest } from "@/lib/server/auth";
import { assertAllowed, assertSize, sniffMime } from "@/lib/server/files/validate";
import { buildKey, putObject } from "@/lib/server/storage/s3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILES = Number(process.env.MAX_FILES_PER_MESSAGE || 3);

export async function POST(req: Request) {
  try {
    const userId = await getUserIdFromRequest();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const form = await req.formData();
    const files = form.getAll("files") as unknown[];

    if (!files.length) return NextResponse.json({ error: "NO_FILES" }, { status: 400 });
    if (files.length > MAX_FILES) return NextResponse.json({ error: "MAX_FILES_EXCEEDED" }, { status: 400 });

    const out: any[] = [];

    for (const f of files) {
      if (!(f instanceof File)) return NextResponse.json({ error: "INVALID_FILE" }, { status: 400 });

      assertSize(f.size);

      const buf = Buffer.from(await f.arrayBuffer());
      const sniffed = await sniffMime(buf);
      const finalMime = assertAllowed(f.name, sniffed, f.type || null);

      const row = await prisma.file.create({
        data: {
          userId,
          filename: f.name,
          mimeType: finalMime,
          sizeBytes: f.size,
          storageKey: "PENDING",
        },
        select: { id: true },
      });

      const key = buildKey(userId, row.id, f.name);
      await putObject(key, buf, finalMime);

      const updated = await prisma.file.update({
        where: { id: row.id },
        data: { storageKey: key },
        select: { id: true, filename: true, mimeType: true, sizeBytes: true },
      });

      out.push({ fileId: updated.id, filename: updated.filename, mimeType: updated.mimeType, sizeBytes: updated.sizeBytes });
    }

    return NextResponse.json({ files: out }, { status: 200 });
  } catch (e: any) {
    const code = e?.message || "UPLOAD_FAILED";
    const status = ["FILE_TOO_LARGE","FILE_TYPE_NOT_ALLOWED","MAX_FILES_EXCEEDED"].includes(code) ? 400 : 500;
    return NextResponse.json({ error: code }, { status });
  }
}
