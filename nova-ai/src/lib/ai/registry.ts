import "server-only";
import type { ModelRow, Provider } from "@/lib/types";

interface ProviderInfo {
  label: string;
  /** Environment variable that must be set for the provider to work. */
  envVar: string;
  keyUrl: string;
  baseURL?: () => string | undefined;
}

export const PROVIDERS: Record<Provider, ProviderInfo> = {
  anthropic: { label: "Anthropic", envVar: "ANTHROPIC_API_KEY", keyUrl: "https://platform.claude.com/settings/keys" },
  openai: { label: "OpenAI", envVar: "OPENAI_API_KEY", keyUrl: "https://platform.openai.com/api-keys" },
  google: {
    label: "Google Gemini",
    envVar: "GEMINI_API_KEY",
    keyUrl: "https://aistudio.google.com/apikey",
    baseURL: () => "https://generativelanguage.googleapis.com/v1beta/openai/",
  },
  openrouter: {
    label: "OpenRouter",
    envVar: "OPENROUTER_API_KEY",
    keyUrl: "https://openrouter.ai/keys",
    baseURL: () => "https://openrouter.ai/api/v1",
  },
  custom: {
    label: "Custom (OpenAI-compatible)",
    envVar: "CUSTOM_AI_BASE_URL",
    keyUrl: "",
    baseURL: () => process.env.CUSTOM_AI_BASE_URL,
  },
};

export function isProviderConfigured(provider: Provider) {
  return Boolean(process.env[PROVIDERS[provider].envVar]);
}

export function apiKeyFor(provider: Provider) {
  return provider === "custom" ? process.env.CUSTOM_AI_API_KEY || "not-needed" : process.env[PROVIDERS[provider].envVar];
}

/** Anthropic and OpenAI search natively; other providers go through Tavily when its key is set. */
export function supportsWebSearch(model: Pick<ModelRow, "provider" | "supports_tools">) {
  if (!model.supports_tools) return false;
  return model.provider === "anthropic" || model.provider === "openai" || Boolean(process.env.TAVILY_API_KEY);
}
