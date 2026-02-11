// app/api/auth/email/start/route.ts
import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/server/db";
import { sendMail } from "@/lib/server/mailer";

export const runtime = "nodejs";

type Body = {
  email?: string;
  conversationId?: string;
};

function sha256(input: string) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getClientIp(req: Request) {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim();
  return req.headers.get("x-real-ip") ?? undefined;
}

async function loadTemplate(req: Request, name: string) {
  const base = process.env.AUTH_BASE_URL || new URL(req.url).origin;
  const url = new URL(`/email-templates/${name}`, base);
  const res = await fetch(url, { cache: "no-store" });

  if (!res.ok) {
    throw new Error(`TEMPLATE_FETCH_FAILED_${res.status}`);
  }
  return res.text();
}

function renderTemplate(html: string, vars: Record<string, string>) {
  let out = html;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, v);
  }
  return out;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Body;
    const email = (body.email || "").trim().toLowerCase();
    const conversationId = (body.conversationId || "").trim();

    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });
    }
    if (!conversationId) {
      return NextResponse.json({ error: "CONVERSATION_ID_REQUIRED" }, { status: 400 });
    }

    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true },
    });
    if (!conv) {
      return NextResponse.json({ error: "CONVERSATION_NOT_FOUND" }, { status: 404 });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = sha256(rawToken);

    const expiresMinutes = Number(process.env.MAGIC_LINK_EXPIRES_MINUTES || 5);
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

    const userAgent = req.headers.get("user-agent") ?? undefined;
    const ip = getClientIp(req);

    const created = await prisma.magicLinkToken.create({
      data: { email, tokenHash, expiresAt, conversationId, ip, userAgent },
      select: { id: true },
    });

    const base = process.env.AUTH_BASE_URL || new URL(req.url).origin;
    const magicLinkUrl = new URL("/api/auth/email/callback", base);
    magicLinkUrl.searchParams.set("token", rawToken);

    // ✅ Load from public URL (works in prod)
    let html = await loadTemplate(req, "magic-link.html");
    html = renderTemplate(html, {
      LOGIN_URL: magicLinkUrl.toString(),
      EXPIRES_MINUTES: String(expiresMinutes),
    });

    // Send
    try {
      await sendMail({
        to: email,
        subject: "Your Link to Log In to AI Multi-Chat",
        text:
          `Use this secure link to sign in:\n\n${magicLinkUrl.toString()}\n\n` +
          `This link expires in ${expiresMinutes} minutes.\n\n` +
          `If you didn’t request this, you can ignore this email.`,
        html,
      });
    } catch (e) {
      // prevent “dead token” if mail fails
      await prisma.magicLinkToken.delete({ where: { id: created.id } }).catch(() => { });
      throw e;
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    console.error("[auth/email/start] error:", err?.message || err);
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
