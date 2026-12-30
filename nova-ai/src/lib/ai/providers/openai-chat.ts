import "server-only";
import OpenAI from "openai";
import { apiKeyFor, PROVIDERS } from "../registry";
import { MAX_STEPS, emptyUsage, fileAsText, type GenerateRequest, type ProviderEvent, type Turn } from "../types";
import { parseArguments } from "./openai-responses";

type ChatMessage = OpenAI.Chat.ChatCompletionMessageParam;

function toMessage(turn: Turn): ChatMessage {
  if (turn.role === "assistant") return { role: "assistant", content: turn.text };
  const content: OpenAI.Chat.ChatCompletionContentPart[] = turn.files.map((file) =>
    file.kind === "image" && file.data
      ? { type: "image_url", image_url: { url: `data:${file.mime};base64,${file.data}` } }
      : { type: "text", text: fileAsText(file) },
  );
  content.push({ type: "text", text: turn.text || "Please look at the attached files." });
  // Plain strings are the most widely supported form among compatible servers.
  return { role: "user", content: content.length === 1 ? turn.text : content };
}

interface PendingCall {
  id: string;
  name: string;
  arguments: string;
  /** Gemini attaches a signature here that must be sent back untouched. */
  extra?: unknown;
}

/** Gemini, OpenRouter, Ollama and anything else that speaks the Chat Completions format. */
export async function* streamOpenAIChat(req: GenerateRequest): AsyncGenerator<ProviderEvent> {
  const { model } = req;
  const client = new OpenAI({ apiKey: apiKeyFor(model.provider), baseURL: PROVIDERS[model.provider].baseURL?.() });
  const messages: ChatMessage[] = [
    { role: "system", content: [req.systemStable, req.systemDynamic].filter(Boolean).join("\n\n") },
    ...req.turns.map(toMessage),
  ];
  const tools: OpenAI.Chat.ChatCompletionTool[] = req.tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  const total = emptyUsage();
  let wroteText = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream = await client.chat.completions.create(
      {
        model: model.model_id,
        messages,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: req.maxOutputTokens,
        ...(tools.length ? { tools } : {}),
        ...(model.supports_effort ? { reasoning_effort: req.effort } : {}),
      },
      { signal: req.signal },
    );

    const calls = new Map<number, PendingCall>();
    let text = "";
    let finish: string | null = null;
    let needsBreak = wroteText;
    let usage: OpenAI.CompletionUsage | undefined;

    for await (const chunk of stream) {
      // Some servers repeat running totals on every chunk, so keep only the last one.
      if (chunk.usage) usage = chunk.usage;
      const choice = chunk.choices[0];
      if (!choice) continue;
      const delta = choice.delta as typeof choice.delta & { reasoning_content?: string; reasoning?: string };
      const reasoning = delta.reasoning_content ?? delta.reasoning;
      if (reasoning) yield { type: "thinking", text: reasoning };
      if (delta.content) {
        text += delta.content;
        yield { type: "text", text: needsBreak ? `\n\n${delta.content}` : delta.content };
        needsBreak = false;
        wroteText = true;
      }
      for (const [position, part] of (delta.tool_calls ?? []).entries()) {
        const key = part.index ?? position;
        const call = calls.get(key) ?? { id: "", name: "", arguments: "" };
        call.id ||= part.id ?? "";
        call.name ||= part.function?.name ?? "";
        call.arguments += part.function?.arguments ?? "";
        call.extra ??= (part as { extra_content?: unknown }).extra_content;
        calls.set(key, call);
      }
      if (choice.finish_reason) finish = choice.finish_reason;
    }

    if (usage) {
      const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
      total.inputTokens += usage.prompt_tokens - cached;
      total.cacheReadTokens += cached;
      total.outputTokens += usage.completion_tokens;
      yield { type: "usage", usage: { ...total } };
    }

    if (calls.size && finish !== "length" && finish !== "content_filter") {
      const list = [...calls.values()].map((c, i) => ({ ...c, id: c.id || `call_${step}_${i}` }));
      messages.push({
        role: "assistant",
        content: text || null,
        tool_calls: list.map((c) => ({
          id: c.id,
          type: "function" as const,
          function: { name: c.name, arguments: c.arguments || "{}" },
          ...(c.extra ? { extra_content: c.extra } : {}),
        })),
      });
      for (const call of list) {
        const args = parseArguments(call.arguments);
        if (call.name === "web_search") {
          total.webSearches++;
          yield { type: "search", query: String((args as { query?: unknown }).query ?? "") };
        }
        const outcome = await req.runTool(call.name, args);
        messages.push({ role: "tool", tool_call_id: call.id, content: outcome.content });
      }
      yield { type: "usage", usage: { ...total } };
      continue;
    }

    yield { type: "finish", reason: finish === "length" ? "length" : finish === "content_filter" ? "refusal" : "stop" };
    return;
  }
  yield { type: "finish", reason: "tool_limit" };
}
