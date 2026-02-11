// middleware.ts
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const AUTH_COOKIE_NAME = "session";

async function isValidSession(token?: string) {
  if (!token) return false;
  const secretStr = process.env.AUTH_SECRET;
  if (!secretStr) return false;

  try {
    const secret = new TextEncoder().encode(secretStr);
    await jwtVerify(token, secret);
    return true;
  } catch {
    return false;
  }
}

function isConversationMessagesPath(pathname: string) {
  return /^\/api\/conversations\/[^/]+\/messages\/?$/.test(pathname);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isPublicPage =
    pathname === "/" ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/public") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/chat");

  // ✅ ADD THIS
  const isGuestConversationCreate =
    pathname === "/api/conversations/guest" || pathname === "/api/conversations/guest/";

  const isPublicApi =
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/public") ||
    pathname === "/api/stripe/webhook" ||
    pathname === "/api/models" ||
    pathname === "/api/me" ||
    pathname === "/api/chat" ||
    isGuestConversationCreate ||          // ✅ allow guest conversation creation
    isConversationMessagesPath(pathname); // ✅ allow guest message fetch

  if (isPublicPage || isPublicApi) return NextResponse.next();

  const shouldProtectPage = pathname.startsWith("/admin");
  const shouldProtectApi = pathname.startsWith("/api");

  if (shouldProtectPage || shouldProtectApi) {
    const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
    const ok = await isValidSession(token);

    if (!ok) {
      if (shouldProtectApi) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const loginUrl = new URL("/auth/login", req.url);
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/chat/:path*", "/admin/:path*", "/api/:path*"],
};
