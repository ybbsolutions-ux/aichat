import "dotenv/config";
import { PrismaClient, Provider } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pkg from "pg";

const { Pool } = pkg;

// IMPORTANT: Prisma v7 + driver adapters => PrismaClient must be created with an adapter
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.providerConfig.createMany({
    data: [
      { provider: Provider.OPENAI, modelId: "gpt-4o", displayName: "GPT-4o", enabled: true, sortOrder: 10 },
      { provider: Provider.OPENAI, modelId: "gpt-4o-mini", displayName: "GPT-4o mini", enabled: true, sortOrder: 20 },
      { provider: Provider.OPENAI, modelId: "gpt-4.1", displayName: "GPT-4.1", enabled: true, sortOrder: 30 },
      { provider: Provider.OPENAI, modelId: "gpt-4.1-mini", displayName: "GPT-4.1 mini", enabled: true, sortOrder: 40 },

      // Newer models (enable only if you want them selectable now)
      { provider: Provider.OPENAI, modelId: "gpt-5", displayName: "GPT-5", enabled: true, sortOrder: 50 },
      { provider: Provider.OPENAI, modelId: "gpt-5-mini", displayName: "GPT-5 mini", enabled: true, sortOrder: 60 },
      { provider: Provider.OPENAI, modelId: "gpt-5-nano", displayName: "GPT-5 nano", enabled: false, sortOrder: 70 },
      { provider: Provider.OPENAI, modelId: "gpt-5.1", displayName: "GPT-5.1", enabled: false, sortOrder: 80 },
      { provider: Provider.OPENAI, modelId: "gpt-5.2", displayName: "GPT-5.2", enabled: false, sortOrder: 90 },

      // Optional “latest” alias (if you want it)
      { provider: Provider.OPENAI, modelId: "gpt-5-chat-latest", displayName: "GPT-5 (latest)", enabled: false, sortOrder: 100 },

      // --- Other providers (keep disabled until keys are ready) ---
      { provider: Provider.CLAUDE, modelId: "claude-3.5-sonnet", displayName: "Claude 3.5 Sonnet", enabled: false, sortOrder: 200 },
      { provider: Provider.GEMINI, modelId: "gemini-1.5-pro", displayName: "Gemini 1.5 Pro", enabled: false, sortOrder: 210 },
      { provider: Provider.DEEPSEEK, modelId: "deepseek-chat", displayName: "DeepSeek Chat", enabled: false, sortOrder: 220 },
      { provider: Provider.GROK, modelId: "grok-2", displayName: "Grok", enabled: false, sortOrder: 230 },
    ],
    skipDuplicates: true,
  });

  console.log("Seeded ProviderConfig");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
