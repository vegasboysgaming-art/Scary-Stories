import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Source } from "@/lib/types";
import { apiKeyFor } from "../registry";
import { MAX_STEPS, emptyUsage, fileAsText, type GenerateRequest, type ProviderEvent, type Turn } from "../types";

type Beta = Anthropic.Beta.BetaMessageParam;
type BetaBlock = Anthropic.Beta.BetaContentBlock;

// Newer models can decline a request with a safety classifier. For these, ask the API to
// retry on the fallback model it recommends instead of returning nothing.
const HAS_FALLBACK = /^claude-(opus-5(-[56])?|sonnet-5-[56]|fable-5(-[12])?)$/;
// The current web search tool needs Claude 4.6 or later; older models take the basic one.
const BASIC_SEARCH_ONLY = /^claude-(3|haiku-4|(opus|sonnet)-4(-[0-5])?(-\d{8})?$)/;

export function anthropicClient() {
  return new Anthropic({ apiKey: apiKeyFor("anthropic") });
}

function toMessage(turn: Turn): Beta {
  if (turn.role === "assistant") return { role: "assistant", content: turn.text };
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const file of turn.files) {
    if (file.kind === "image" && file.data) {
      content.push({
        type: "image",
        source: { type: "base64", media_type: file.mime as Anthropic.Beta.BetaBase64ImageSource["media_type"], data: file.data },
      });
    } else if (file.kind === "pdf" && file.data) {
      content.push({
        type: "document",
        title: file.name,
        source: { type: "base64", media_type: "application/pdf", data: file.data },
      });
    } else {
      content.push({ type: "text", text: fileAsText(file) });
    }
  }
  content.push({ type: "text", text: turn.text || "Please look at the attached files." });
  return { role: "user", content };
}

/**
 * When a request falls back part-way through, the API rejects private reasoning and
 * unfinished tool calls from the model that declined, so drop them before replaying.
 */
export function replayable(content: BetaBlock[]): BetaBlock[] {
  const boundary = content.findLastIndex((b) => b.type === "fallback");
  if (boundary < 0) return content;
  const answered = new Set(content.flatMap((b) => ("tool_use_id" in b ? [b.tool_use_id] : [])));
  return content.filter((b, i) => {
    if (i >= boundary) return true;
    if (b.type === "text" || b.type === "fallback" || "tool_use_id" in b) return true;
    return b.type === "server_tool_use" && answered.has(b.id);
  });
}

export async function* streamAnthropic(req: GenerateRequest): AsyncGenerator<ProviderEvent> {
  const client = anthropicClient();
  const { model } = req;
  const messages: Beta[] = req.turns.map(toMessage);
  const tools: Anthropic.Beta.BetaToolUnion[] = req.tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }));
  if (req.webSearch) {
    tools.push(
      BASIC_SEARCH_ONLY.test(model.model_id)
        ? { type: "web_search_20250305", name: "web_search", max_uses: 5 }
        : { type: "web_search_20260318", name: "web_search", max_uses: 5 },
    );
  }

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: req.systemStable, cache_control: { type: "ephemeral" } },
  ];
  if (req.systemDynamic) system.push({ type: "text", text: req.systemDynamic });

  const total = emptyUsage();
  const cited = new Map<string, Source>();
  const found = new Map<string, Source>();
  let container: string | undefined;
  let wroteText = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream = client.beta.messages.stream(
      {
        model: model.model_id,
        max_tokens: req.maxOutputTokens,
        system,
        messages,
        cache_control: { type: "ephemeral" },
        ...(tools.length ? { tools } : {}),
        ...(container ? { container } : {}),
        ...(model.supports_effort
          ? { thinking: { type: "adaptive", display: "summarized" }, output_config: { effort: req.effort } }
          : {}),
        ...(HAS_FALLBACK.test(model.model_id)
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }
          : {}),
      },
      { signal: req.signal },
    );

    const before = { ...total };
    const toolJson = new Map<number, string>();
    // Text that resumes after a tool ran starts a new paragraph.
    let needsBreak = wroteText;

    for await (const event of stream) {
      if (event.type === "message_start") {
        const u = event.message.usage;
        total.inputTokens = before.inputTokens + u.input_tokens;
        total.cacheReadTokens = before.cacheReadTokens + (u.cache_read_input_tokens ?? 0);
        total.cacheWriteTokens = before.cacheWriteTokens + (u.cache_creation_input_tokens ?? 0);
        yield { type: "usage", usage: { ...total } };
      } else if (event.type === "content_block_start") {
        const block = event.content_block;
        if (block.type === "server_tool_use" || block.type === "tool_use") {
          needsBreak = wroteText;
          if (block.name === "web_search") toolJson.set(event.index, "");
        } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          for (const r of block.content) found.set(r.url, { url: r.url, title: r.title || r.url });
        }
      } else if (event.type === "content_block_delta") {
        const delta = event.delta;
        if (delta.type === "text_delta") {
          yield { type: "text", text: needsBreak ? `\n\n${delta.text}` : delta.text };
          needsBreak = false;
          wroteText = true;
        } else if (delta.type === "thinking_delta" && delta.thinking) {
          yield { type: "thinking", text: delta.thinking };
        } else if (delta.type === "citations_delta" && delta.citation.type === "web_search_result_location") {
          cited.set(delta.citation.url, { url: delta.citation.url, title: delta.citation.title || delta.citation.url });
        } else if (delta.type === "input_json_delta" && toolJson.has(event.index)) {
          toolJson.set(event.index, toolJson.get(event.index) + delta.partial_json);
        }
      } else if (event.type === "content_block_stop") {
        const json = toolJson.get(event.index);
        if (json) {
          let query = "";
          try {
            query = String(JSON.parse(json).query ?? "");
          } catch {
            // The query is only shown as a status line; an unreadable one is not worth failing for.
          }
          yield { type: "search", query };
        }
        if (stream.currentMessage?.content[event.index]?.type === "thinking") yield { type: "thinking", text: "\n\n" };
      }
    }

    const message = await stream.finalMessage();
    const u = message.usage;
    total.inputTokens = before.inputTokens + u.input_tokens;
    total.cacheReadTokens = before.cacheReadTokens + (u.cache_read_input_tokens ?? 0);
    total.cacheWriteTokens = before.cacheWriteTokens + (u.cache_creation_input_tokens ?? 0);
    total.outputTokens = before.outputTokens + u.output_tokens;
    total.webSearches = before.webSearches + (u.server_tool_use?.web_search_requests ?? 0);
    yield { type: "usage", usage: { ...total } };
    container = message.container?.id ?? container;
    const content = replayable(message.content);

    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content } as Beta);
      continue;
    }
    if (message.stop_reason === "tool_use") {
      const calls = content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      const results = await Promise.all(
        calls.map(async (call): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
          const outcome = await req.runTool(call.name, call.input);
          return { type: "tool_result", tool_use_id: call.id, content: outcome.content, is_error: outcome.isError };
        }),
      );
      messages.push({ role: "assistant", content } as Beta);
      messages.push({ role: "user", content: results });
      continue;
    }

    const sources = [...(cited.size ? cited : found).values()].slice(0, 12);
    if (sources.length) yield { type: "sources", sources };
    yield {
      type: "finish",
      reason: message.stop_reason === "refusal" ? "refusal" : message.stop_reason === "max_tokens" ? "length" : "stop",
    };
    return;
  }
  yield { type: "finish", reason: "tool_limit" };
}
