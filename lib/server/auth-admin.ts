// lib/server/auth-admin.ts
import { redirect } from "next/navigation";
import { prisma } from "@/lib/server/db";
import { getUserIdFromRequest } from "@/lib/server/auth";
import { NextResponse } from "next/server";

export type CurrentAdmin = {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  isBlocked: boolean;
  createdAt: Date;
  preferredLanguage: string;
};

export async function getCurrentUserWithRole(): Promise<CurrentAdmin | null> {
  const userId = await getUserIdFromRequest();
  if (!userId) return null;

  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isBlocked: true,
      createdAt: true,
      preferredLanguage: true,
    },
  }) as any;
}

/**
 * Server Components/layouts protection for /admin pages.
 * - Not logged in => redirect to login with ?from=
 * - Blocked or not admin => redirect to /chat (or /403)
 */
export async function requireAdmin(fromPath = "/admin"): Promise<CurrentAdmin> {
  const user = await getCurrentUserWithRole();

  if (!user) {
    redirect(`/auth/login?from=${encodeURIComponent(fromPath)}`);
  }

  if (user.isBlocked) {
    redirect("/auth/login?error=blocked");
  }

  if (user.role !== "ADMIN") {
    redirect("/chat"); // or "/403"
  }

  return user;
}

/**
 * API routes protection (use inside /api/admin/* routes).
 * Returns either { ok:true, admin } or { ok:false, res } with 401/403 JSON.
 */
export async function requireAdminApi() {
  const user = await getCurrentUserWithRole();

  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (user.isBlocked || user.role !== "ADMIN") {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { ok: true as const, admin: user };
}
