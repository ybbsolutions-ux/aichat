// lib/server/models.ts
import { prisma } from "@/lib/server/db";
import { Provider } from "@prisma/client";

export async function getDefaultEnabledModel() {
  const cfg = await prisma.providerConfig.findFirst({
    where: { enabled: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { provider: true, modelId: true },
  });

  // Safe dev fallback (optional). You can throw instead if you prefer strict behavior.
  return (
    cfg ?? {
      provider: Provider.OPENAI,
      modelId: process.env.DEFAULT_OPENAI_MODEL || "gpt-4.1-mini",
    }
  );
}
