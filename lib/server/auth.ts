// lib/server/auth.ts
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/server/db";
import { NextResponse } from "next/server";

export type ApiUser = {
  id: string;
  email: string;
  role: "USER" | "ADMIN";
  isBlocked: boolean;
  preferredLanguage: string;
  name: string | null;
};

const AUTH_COOKIE_NAME = "session";

// IMPORTANT: in production, AUTH_SECRET must be set (no weak fallback).
const secretStr = process.env.AUTH_SECRET;
const secret = new TextEncoder().encode(secretStr || "dev-secret-change-me");

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

export async function getUserIdFromRequest(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret);
    return payload.sub as string;
  } catch {
    return null;
  }
}

export async function getCurrentUser() {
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
      preferredLanguage: true,
      createdAt: true,
      lastLoginAt: true,
      lastSeenAt: true,
    },
  });
}

export async function setSessionCookie(userId: string) {
  const token = await createSessionToken(userId);
  const cookieStore = await cookies();

  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Use inside API routes (server only).
 */
export async function requireUserApi() {
  const userId = await getUserIdFromRequest();

  if (!userId) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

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

  if (!user) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (user.isBlocked) {
    return {
      ok: false as const,
      res: NextResponse.json({ error: "Blocked" }, { status: 403 }),
    };
  }

  return { ok: true as const, user: user as ApiUser };
}
