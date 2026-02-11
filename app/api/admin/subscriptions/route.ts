import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireAdminApi } from "@/lib/server/auth-admin";
import { Plan, SubscriptionStatus } from "@prisma/client";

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

  const q = (url.searchParams.get("q") ?? "").trim(); // email search
  const status = url.searchParams.get("status"); // ACTIVE/TRIALING/...
  const plan = url.searchParams.get("plan"); // MONTHLY/QUARTERLY
  const createdFrom = url.searchParams.get("createdFrom");
  const createdTo = url.searchParams.get("createdTo");

  const where: any = {};

  if (q) where.user = { email: { contains: q, mode: "insensitive" } };

  if (status && Object.values(SubscriptionStatus).includes(status as any)) {
    where.status = status;
  }

  if (plan && Object.values(Plan).includes(plan as any)) {
    where.plan = plan;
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

  const [total, subscriptions] = await prisma.$transaction([
    prisma.subscription.count({ where }),
    prisma.subscription.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        plan: true,
        status: true,
        provider: true,
        providerCustomerId: true,
        providerSubscriptionId: true,
        providerPlanId: true,
        currentPeriodEnd: true,
        trialEnd: true,
        cancelAtPeriodEnd: true,
        // endedAt: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        createdAt: true,
        user: { select: { id: true, email: true } },
      },
    }),
  ]);

  return NextResponse.json({ page, pageSize, total, subscriptions }, { status: 200 });
}
