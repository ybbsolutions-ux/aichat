// app/api/user/language/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
// import { getUserIdFromRequest } from "@/lib/server/auth";
import { withUserAuth } from "@/lib/server/auth-wrappers";
import { SUPPORTED_LANGS, type LangCode } from "@/lib/i18n";

export const runtime = "nodejs";

export const POST = withUserAuth(async ({ req, user }) => {
  try {
    console.log("[LANG] userId =", user.id);

    const body = await req.json().catch(() => null);
    const lang = body?.lang as string | undefined;
    console.log("[LANG] body.lang =", lang);

    if (!lang || !SUPPORTED_LANGS.includes(lang as LangCode)) {
      return NextResponse.json({ error: "Invalid language" }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { preferredLanguage: lang }, 
      select: { id: true, preferredLanguage: true },
    });

    console.log("[LANG] updated user =", updated);

    const res = NextResponse.json({ ok: true, lang: updated.preferredLanguage });

    res.cookies.set("lang", lang, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });

    return res;
  } catch (err) {
    console.error("Update language error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
});
