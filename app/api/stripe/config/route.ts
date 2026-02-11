// app/api/stripe/config/route.ts
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  if (!key || typeof key !== "string") {
    return NextResponse.json(
      { error: "Missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY on server" },
      { status: 500 }
    );
  }

  return NextResponse.json({ publishableKey: key }, { status: 200 });
}
