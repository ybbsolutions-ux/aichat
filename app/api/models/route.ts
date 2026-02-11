// app/api/models/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/db";
import { Provider } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await prisma.providerConfig.findMany({
    orderBy: [{ provider: "asc" }, { sortOrder: "asc" }, { modelId: "asc" }],
    select: {
      id: true,
      provider: true,
      modelId: true,
      displayName: true,
      enabled: true,
      sortOrder: true,
    },
  });

  /**
   * NOTE:
   * You do NOT have `isPremiumOnly` in your schema, so we derive it here.
   * If you want admin-manageable premiumOnly per-model, add a boolean column later.
   */
  const derivedPremiumOnly = (provider: Provider) => provider !== Provider.OPENAI;

  // DB models
  const dbModels = rows.map((r) => ({
    id: r.id,
    provider: r.provider,
    modelId: r.modelId,
    label: r.displayName || r.modelId,
    enabled: r.enabled,
    premiumOnly: derivedPremiumOnly(r.provider),
    comingSoon: false,
  }));

  /**
   * Optional “coming soon” items.
   * If you don't want duplicates, we'll only add them if they are NOT already in DB.
   */
  const comingSoonSeed = [
    { provider: Provider.CLAUDE, modelId: "claude-3.5-sonnet", label: "Claude (Sonnet)", premiumOnly: true },
    { provider: Provider.GEMINI, modelId: "gemini-1.5-pro", label: "Gemini (Pro)", premiumOnly: true },
    { provider: Provider.DEEPSEEK, modelId: "deepseek-chat", label: "DeepSeek (Chat)", premiumOnly: true },
    { provider: Provider.GROK, modelId: "grok-2", label: "Grok", premiumOnly: true },
  ];

  const existingKeys = new Set(dbModels.map((m) => `${m.provider}:${m.modelId}`));

  const comingSoon = comingSoonSeed
    .filter((m) => !existingKeys.has(`${m.provider}:${m.modelId}`))
    .map((m) => ({
      id: null as any, // UI can handle null id for comingSoon
      provider: m.provider,
      modelId: m.modelId,
      label: m.label,
      enabled: false,
      premiumOnly: m.premiumOnly,
      comingSoon: true,
    }));

  const models = [...dbModels, ...comingSoon];

  return NextResponse.json(
    { models },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  );
}
