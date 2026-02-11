// app/api/auth/facebook/start/route.ts
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const conversationId = url.searchParams.get("conversationId");
  const from = conversationId
    ? `/chat?conversationId=${encodeURIComponent(conversationId)}`
    : (url.searchParams.get("from") || "/chat");

  const clientId = process.env.FACEBOOK_CLIENT_ID!;
  const redirectBase =
    process.env.AUTH_BASE_URL || url.origin || "http://localhost:3000";
  const redirectUri = `${redirectBase}/api/auth/facebook/callback`;

  const state = from; // ✅ do NOT encode manually

  const authUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "email,public_profile");

  return NextResponse.redirect(authUrl.toString());
}
