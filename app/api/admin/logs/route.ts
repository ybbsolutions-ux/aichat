import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";
import { UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

function parseYmdToUtcStart(ymd: string) {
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
  const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")));

  const q = (url.searchParams.get("q") ?? "").trim(); // email search (user/admin)
  const eventType = url.searchParams.get("eventType"); // UsageEventType
  const createdFrom = url.searchParams.get("createdFrom");
  const createdTo = url.searchParams.get("createdTo");

  const where: any = {};

  if (eventType && Object.values(UsageEventType).includes(eventType as any)) {
    where.eventType = eventType;
  }

  if (createdFrom || createdTo) {
    where.createdAt = {};
    if (createdFrom) {
      const from = parseYmdToUtcStart(createdFrom);
      if (from) where.createdAt.gte = from;
    }
    if (createdTo) {
      const toNext = parseYmdToUtcNextDayStart(createdTo);
      if (toNext) where.createdAt.lt = toNext;
    }
  }

  if (q) {
    where.OR = [
      { user: { email: { contains: q, mode: "insensitive" } } },
      { admin: { email: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, logs] = await prisma.$transaction([
    prisma.usageLog.count({ where }),
    prisma.usageLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        createdAt: true,
        eventType: true,
        provider: true,
        model: true,
        ip: true,
        userAgent: true,
        affectedEntityType: true,
        affectedEntityId: true,
        user: { select: { id: true, email: true } },
        admin: { select: { id: true, email: true } },
        conversationId: true,
        metadata: true,
      },
    }),
  ]);

  return NextResponse.json({ page, pageSize, total, logs }, { status: 200 });
}
