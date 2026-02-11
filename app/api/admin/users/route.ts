import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";

export const runtime = "nodejs";

function parseYmdToUtcStart(ymd: string) {
  // ymd: "YYYY-MM-DD"
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function parseYmdToUtcNextDayStart(ymd: string) {
  const start = parseYmdToUtcStart(ymd);
  if (!start) return null;
  const next = new Date(start);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

export async function GET(req: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.res;

  const url = new URL(req.url);

  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const pageSize = Math.min(
    50,
    Math.max(1, Number(url.searchParams.get("pageSize") ?? "20"))
  );

  const q = (url.searchParams.get("q") ?? "").trim();
  const role = url.searchParams.get("role"); // USER | ADMIN | null
  const blocked = url.searchParams.get("blocked"); // "true" | "false" | null
  const createdFrom = url.searchParams.get("createdFrom"); // YYYY-MM-DD
  const createdTo = url.searchParams.get("createdTo"); // YYYY-MM-DD

  const where: any = {};

  if (q) where.email = { contains: q, mode: "insensitive" };
  if (role === "USER" || role === "ADMIN") where.role = role;

  if (blocked === "true") where.isBlocked = true;
  if (blocked === "false") where.isBlocked = false;

  if (createdFrom || createdTo) {
    where.createdAt = {};
    if (createdFrom) {
      const fromDate = parseYmdToUtcStart(createdFrom);
      if (fromDate) where.createdAt.gte = fromDate;
    }
    if (createdTo) {
      // exclusive next-day start (includes entire createdTo day)
      const toNext = parseYmdToUtcNextDayStart(createdTo);
      if (toNext) where.createdAt.lt = toNext;
    }
  }

  const [total, users] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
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
  ]);

  return NextResponse.json({ page, pageSize, total, users }, { status: 200 });
}
