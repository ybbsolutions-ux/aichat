// lib/server/auth-wrappers.ts
import type { ApiUser } from "@/lib/server/auth";
import { requireUserApi, getUserIdFromRequest } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { NextResponse } from "next/server";

/**
 * Enforce auth for API route handlers.
 * Route handlers receive `Request` (NOT NextRequest).
 */
export function withUserAuth(
  handler: (ctx: { req: Request; user: ApiUser }) => Promise<Response>
) {
  return async (req: Request) => {
    const auth = await requireUserApi();
    if (!auth.ok) return auth.res;
    return handler({ req, user: auth.user });
  };
}

/**
 * Auth required (supports Next route context, e.g. params)
 */
export function withUserAuthRoute<Ctx>(
  handler: (ctx: { req: Request; user: ApiUser; context: Ctx }) => Promise<Response>
) {
  return async (req: Request, context: Ctx) => {
    const auth = await requireUserApi();
    if (!auth.ok) return auth.res;
    return handler({ req, user: auth.user as ApiUser, context });
  };
}

/**
 * Optional auth: returns user or null.
 */
export function withOptionalUserAuth(
  handler: (ctx: { req: Request; user: ApiUser | null }) => Promise<Response>
) {
  return async (req: Request) => {
    const userId = await getUserIdFromRequest();
    if (!userId) return handler({ req, user: null });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        isBlocked: true,
        preferredLanguage: true,
        name: true,
      },
    });

    if (!user) return handler({ req, user: null });

    if (user.isBlocked) {
      return NextResponse.json(
        { error: "Blocked" },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    return handler({ req, user: user as ApiUser });
  };
}
