import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { ModelRow, Provider } from "@/lib/types";
import { anthropicClient, streamAnthropic } from "./providers/anthropic";
import { streamOpenAIChat } from "./providers/openai-chat";
import { streamOpenAIResponses } from "./providers/openai-responses";
import { apiKeyFor, PROVIDERS } from "./registry";
import { emptyUsage, type GenerateRequest, type ProviderEvent, type Usage } from "./types";

/** The one entry point for talking to a model, whichever company runs it. */
export function streamModel(req: GenerateRequest): AsyncGenerator<ProviderEvent> {
  switch (req.model.provider) {
    case "anthropic":
      return streamAnthropic(req);
    case "openai":
      return streamOpenAIResponses(req);
    default:
      return streamOpenAIChat(req);
  }
}

/** A single short, non-streamed answer. Used for titles, summaries and connection tests. */
export async function completeText(options: {
  model: ModelRow;
  system: string;
  prompt: string;
  maxOutputTokens: number;
  signal: AbortSignal;
}): Promise<{ text: string; usage: Usage; refused: boolean }> {
  let text = "";
  let usage = emptyUsage();
  let refused = false;
  const events = streamModel({
    model: options.model,
    systemStable: options.system,
    systemDynamic: "",
    turns: [{ role: "user", text: options.prompt, files: [] }],
    effort: "low",
    webSearch: false,
    tools: [],
    runTool: async () => ({ content: "Not available.", isError: true }),
    maxOutputTokens: Math.min(options.maxOutputTokens, options.model.max_output_tokens),
    signal: options.signal,
  });
  for await (const event of events) {
    if (event.type === "text") text += event.text;
    if (event.type === "usage") usage = event.usage;
    if (event.type === "finish") refused = event.reason === "refusal";
  }
  return { text: text.trim(), usage, refused };
}

/** Asks a provider which models the configured key can use. */
export async function listProviderModels(provider: Provider): Promise<{ id: string; name: string }[]> {
  if (provider === "anthropic") {
    const models: { id: string; name: string }[] = [];
    for await (const m of anthropicClient().models.list()) models.push({ id: m.id, name: m.display_name });
    return models;
  }
  const client = new OpenAI({ apiKey: apiKeyFor(provider), baseURL: PROVIDERS[provider].baseURL?.() });
  const models: { id: string; name: string }[] = [];
  for await (const m of client.models.list()) {
    const id = m.id.replace(/^models\//, "");
    models.push({ id, name: (m as { name?: string }).name ?? id });
  }
  return models.sort((a, b) => a.id.localeCompare(b.id));
}

export function costOf(model: ModelRow, usage: Usage) {
  // Both built-in search tools list at $10 per 1,000 searches.
  const searches = model.provider === "anthropic" || model.provider === "openai" ? usage.webSearches * 0.01 : 0;
  return (
    (usage.inputTokens * Number(model.input_price) +
      usage.outputTokens * Number(model.output_price) +
      usage.cacheReadTokens * Number(model.cache_read_price) +
      usage.cacheWriteTokens * Number(model.cache_write_price)) /
      1_000_000 +
    searches
  );
}

/** Turns a provider failure into something a person can act on. */
export function explainProviderError(error: unknown): string {
  if (error instanceof Anthropic.APIConnectionError || error instanceof OpenAI.APIConnectionError) {
    return "Couldn't reach the AI provider. Check your connection and try again.";
  }
  if (error instanceof Anthropic.APIError || error instanceof OpenAI.APIError) {
    const status = error.status as number | undefined;
    if (status === 401 || status === 403) return "The AI provider rejected this site's API key. The administrator needs to check it.";
    if (status === 402) return "This site's AI provider account is out of credit. The administrator needs to top it up.";
    if (status === 404) return "This model isn't available from the provider. Pick a different model.";
    if (status === 413) return "That's too much for one message. Try fewer or smaller files.";
    if (status === 429) return "The AI provider is busy with too many requests. Wait a moment and try again.";
    if (status === 400 && /too long|context|maximum.*tokens/i.test(error.message)) {
      return "This conversation is too long for the chosen model. Start a new chat or remove some files.";
    }
    if (status === 400) return "The model couldn't process that request. Try rewording it, or pick a different model.";
    return "The AI provider is having trouble right now. Try again in a moment.";
  }
  return "The reply was interrupted by an unexpected problem. Please try again.";
}
