import "server-only";
import { cache } from "react";
import { isProviderConfigured, supportsWebSearch } from "@/lib/ai/registry";
import { adminClient } from "@/lib/supabase/admin";
import type { AppSettings, Features, ModelOption, ModelRow } from "@/lib/types";
import { ApiError, must } from "./http";

export const getSettings = cache(async (): Promise<AppSettings> => {
  const row = must(await adminClient().from("app_settings").select("*").single()) as AppSettings;
  return { ...row, monthly_budget_usd: row.monthly_budget_usd === null ? null : Number(row.monthly_budget_usd) };
});

export const getAllModels = cache(async (): Promise<ModelRow[]> => {
  return must(await adminClient().from("models").select("*").order("sort_order").order("display_name")) as ModelRow[];
});

/** Models people can actually use right now: switched on, and with an API key present. */
export async function getUsableModels(): Promise<ModelRow[]> {
  return (await getAllModels()).filter((m) => m.enabled && isProviderConfigured(m.provider));
}

export function toOption(m: ModelRow): ModelOption {
  return {
    id: m.id,
    name: m.display_name,
    description: m.description,
    provider: m.provider,
    vision: m.supports_vision,
    effort: m.supports_effort,
    webSearch: supportsWebSearch(m),
    rank: m.min_rank,
  };
}

export function toFeatures(s: AppSettings): Features {
  return {
    webSearch: s.web_search_enabled,
    uploads: s.uploads_enabled,
    sharing: s.sharing_enabled,
    memory: s.memory_enabled,
    transcription: Boolean(process.env.OPENAI_API_KEY),
    disabledTools: s.disabled_tools,
    announcement: s.announcement,
  };
}

export type Tool = "image" | "video" | "audio" | "music" | "code" | "research" | "documents" | "community";

export async function requireTool(tool: Tool) {
  const settings = await getSettings();
  if (settings.disabled_tools.includes(tool)) throw new ApiError(403, "This tool is switched off at the moment.");
  return settings;
}
