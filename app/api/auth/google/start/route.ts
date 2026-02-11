// app/api/auth/google/start/route.ts
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const conversationId = url.searchParams.get("conversationId");
  const from = conversationId
    ? `/chat?conversationId=${encodeURIComponent(conversationId)}`
    : (url.searchParams.get("from") || "/chat");

  const clientId = process.env.GOOGLE_CLIENT_ID!;
  const redirectBase = process.env.AUTH_BASE_URL || "http://localhost:3000";
  const redirectUri = `${redirectBase}/api/auth/google/callback`;

  const state = from; // no encode here

  const scope = ["openid", "email", "profile"].join(" ");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", scope);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");

  return NextResponse.redirect(authUrl.toString());
}
