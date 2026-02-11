// lib/server/ai.ts
import OpenAI from "openai";
import { getDefaultEnabledModel } from "@/lib/server/models";
import { Provider } from "@prisma/client";

export type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

type ChatOptions = {
  /**
   * If provided, this model ID will be used instead of getDefaultEnabledModel().
   * Use this for free/limited users (e.g. gpt-4o-mini).
   */
  forceModelId?: string;
};

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export async function chatWithOpenAI(messages: ChatMessage[], opts?: ChatOptions) {
  // If forced model is set, we skip ProviderConfig and directly call OpenAI.
  // This is important for limited-mode where the backend must enforce a "basic model".
  if (opts?.forceModelId) {
    const response = await openai.chat.completions.create({
      model: opts.forceModelId,
      messages,
    });

    const content = response.choices[0]?.message?.content ?? "";
    return {
      content,
      provider: "openai" as const,
      model: response.model,          // what OpenAI reports
      modelId: opts.forceModelId,     // what we requested
    };
  }

  // Default behavior: use your enabled model config from DB
  const cfg = await getDefaultEnabledModel();

  if (cfg.provider !== Provider.OPENAI) {
    throw new Error(`Provider not supported yet: ${cfg.provider}`);
  }

  const response = await openai.chat.completions.create({
    model: cfg.modelId,
    messages,
  });

  const content = response.choices[0]?.message?.content ?? "";
  return {
    content,
    provider: "openai" as const,
    model: response.model,      // what OpenAI reports
    modelId: cfg.modelId,       // what YOU requested (store this!)
  };
}
