import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";
import { UsageEventType } from "@prisma/client";

export const runtime = "nodejs";

type DayRow = { day: Date; count: number };
type WeekRow = { week: Date; count: number };

export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.res;

  const [userCount, activeSubscriberCount, messagesTotal, topModels] =
    await prisma.$transaction([
      prisma.user.count(),

      // Active subscribers (adjust if you want ACTIVE only)
      prisma.subscription.count({
        where: { status: { in: ["ACTIVE", "TRIALING"] } },
      }),

      prisma.usageLog.count({
        where: { eventType: UsageEventType.CHAT_MESSAGE_SENT },
      }),

      prisma.usageLog.groupBy({
        by: ["provider", "model"],
        where: {
          eventType: UsageEventType.CHAT_MESSAGE_SENT,
          provider: { not: null },
          model: { not: null },
        },
        _count: { id: true },                 // count rows via id
        orderBy: { _count: { id: "desc" } },  // order by that count
        take: 8,
      }),
    ]);

  // Messages per day (last 14 days, includes zeros)
  const perDay = (await prisma.$queryRaw`
    WITH days AS (
      SELECT generate_series(
        date_trunc('day', now()) - interval '13 days',
        date_trunc('day', now()),
        interval '1 day'
      ) AS day
    )
    SELECT
      d.day::date AS day,
      COALESCE(COUNT(l."id"), 0)::int AS count
    FROM days d
    LEFT JOIN "UsageLog" l
      ON l."createdAt" >= d.day
     AND l."createdAt" < d.day + interval '1 day'
     AND l."eventType" = 'CHAT_MESSAGE_SENT'
    GROUP BY d.day
    ORDER BY d.day ASC;
  `) as DayRow[];

  // Messages per week (last 12 weeks, includes zeros)
  const perWeek = (await prisma.$queryRaw`
    WITH weeks AS (
      SELECT generate_series(
        date_trunc('week', now()) - interval '11 weeks',
        date_trunc('week', now()),
        interval '1 week'
      ) AS week
    )
    SELECT
      w.week::date AS week,
      COALESCE(COUNT(l."id"), 0)::int AS count
    FROM weeks w
    LEFT JOIN "UsageLog" l
      ON l."createdAt" >= w.week
     AND l."createdAt" < w.week + interval '1 week'
     AND l."eventType" = 'CHAT_MESSAGE_SENT'
    GROUP BY w.week
    ORDER BY w.week ASC;
  `) as WeekRow[];

  return NextResponse.json(
    {
      userCount,
      activeSubscriberCount,
      messagesTotal,
      messagesPerDay: perDay.map((r) => ({
        day: r.day.toISOString().slice(0, 10),
        count: r.count,
      })),
      messagesPerWeek: perWeek.map((r) => ({
        week: r.week.toISOString().slice(0, 10),
        count: r.count,
      })),
      topModels,
    },
    { status: 200 }
  );
}
