// Re-export types from schemas
export type {
  JobMatchRecommendation,
  JobMatchScores,
  JobMatchResult,
  JobMatchData,
} from "./ai.schemas";

// AI MODEL

export interface AiModel {
  provider: AiProvider;
  model: string | undefined;
}

// Provider enum - extensible for future providers
export enum AiProvider {
  OLLAMA = "ollama",
  OPENAI = "openai",
  DEEPSEEK = "deepseek",
  GEMINI = "gemini",
  OPENROUTER = "openrouter",
  OPENAI_COMPATIBLE = "openai-compatible",
}

// Default models per provider
export enum OllamaModel {
  QWEN3_5_9B = "qwen3.5:9b",
}

export enum OpenaiModel {
  GPT3_5 = "gpt-3.5-turbo",
  GPT4O = "gpt-4o",
  GPT4O_MINI = "gpt-4o-mini",
}

export enum DeepseekModel {
  DEEPSEEK_CHAT = "deepseek-chat",
  DEEPSEEK_REASONER = "deepseek-reasoner",
}

export enum GeminiModel {
  GEMINI_2_0_FLASH = "gemini-2.0-flash",
  GEMINI_2_0_FLASH_LITE = "gemini-2.0-flash-lite",
  GEMINI_1_5_PRO = "gemini-1.5-pro",
  GEMINI_1_5_FLASH = "gemini-1.5-flash",
}

// Deployment-wide default, e.g. NEXT_PUBLIC_DEFAULT_AI_PROVIDER=gemini and
// NEXT_PUBLIC_DEFAULT_AI_MODEL=gemini-3.5-flash-lite. NEXT_PUBLIC_ so client
// components see it too; inlined at build time, so redeploy after changing.
const envProvider = process.env.NEXT_PUBLIC_DEFAULT_AI_PROVIDER;
const envDefaultProvider = (Object.values(AiProvider) as string[]).includes(
  envProvider ?? "",
)
  ? (envProvider as AiProvider)
  : undefined;
const envDefaultModel = envDefaultProvider
  ? process.env.NEXT_PUBLIC_DEFAULT_AI_MODEL || undefined
  : undefined;

export const defaultModel: AiModel = envDefaultProvider
  ? { provider: envDefaultProvider, model: envDefaultModel }
  : {
      provider: AiProvider.OLLAMA,
      model: OllamaModel.QWEN3_5_9B,
    };
