import "server-only";
import OpenAI from "openai";
import type { Source } from "@/lib/types";
import { apiKeyFor } from "../registry";
import { MAX_STEPS, emptyUsage, fileAsText, type GenerateRequest, type ProviderEvent, type Turn } from "../types";

type Input = OpenAI.Responses.ResponseInputItem;

function toInput(turn: Turn): Input {
  if (turn.role === "assistant") return { role: "assistant", content: turn.text };
  const content: OpenAI.Responses.ResponseInputContent[] = turn.files.map((file) => {
    if (file.kind === "image" && file.data) {
      return { type: "input_image", detail: "auto", image_url: `data:${file.mime};base64,${file.data}` };
    }
    if (file.kind === "pdf" && file.data) {
      return { type: "input_file", filename: file.name, file_data: `data:application/pdf;base64,${file.data}` };
    }
    return { type: "input_text", text: fileAsText(file) };
  });
  content.push({ type: "input_text", text: turn.text || "Please look at the attached files." });
  return { role: "user", content };
}

/** OpenAI's own models, through the Responses API (which allows reasoning, tools and web search together). */
export async function* streamOpenAIResponses(req: GenerateRequest): AsyncGenerator<ProviderEvent> {
  const client = new OpenAI({ apiKey: apiKeyFor("openai") });
  const { model } = req;
  const input: Input[] = req.turns.map(toInput);
  const tools: OpenAI.Responses.Tool[] = req.tools.map((t) => ({
    type: "function",
    name: t.name,
    description: t.description,
    parameters: t.parameters,
    strict: false,
  }));
  if (req.webSearch) tools.push({ type: "web_search" });

  const total = emptyUsage();
  const sources = new Map<string, Source>();
  let wroteText = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream = await client.responses.create(
      {
        model: model.model_id,
        instructions: [req.systemStable, req.systemDynamic].filter(Boolean).join("\n\n"),
        input,
        stream: true,
        store: false,
        max_output_tokens: req.maxOutputTokens,
        ...(tools.length ? { tools } : {}),
        ...(model.supports_effort
          ? { reasoning: { effort: req.effort }, include: ["reasoning.encrypted_content"] }
          : {}),
      },
      { signal: req.signal },
    );

    let final: OpenAI.Responses.Response | undefined;
    let needsBreak = wroteText;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
        yield { type: "text", text: needsBreak ? `\n\n${event.delta}` : event.delta };
        needsBreak = false;
        wroteText = true;
      } else if (event.type === "response.output_item.done" && event.item.type === "web_search_call") {
        total.webSearches++;
        needsBreak = wroteText;
        const action = event.item.action;
        yield { type: "search", query: action && "query" in action ? (action.query ?? "") : "" };
      } else if (event.type === "response.completed" || event.type === "response.incomplete") {
        final = event.response;
      } else if (event.type === "response.failed") {
        throw new Error(event.response.error?.message ?? "The model failed to respond.");
      } else if (event.type === "error") {
        throw new Error(event.message);
      }
    }
    if (!final) throw new Error("The model's reply ended early.");

    const u = final.usage;
    if (u) {
      const cached = u.input_tokens_details?.cached_tokens ?? 0;
      total.inputTokens += u.input_tokens - cached;
      total.cacheReadTokens += cached;
      total.outputTokens += u.output_tokens;
    }
    yield { type: "usage", usage: { ...total } };

    for (const item of final.output) {
      if (item.type !== "message") continue;
      for (const part of item.content) {
        if (part.type !== "output_text") continue;
        for (const a of part.annotations) {
          if (a.type === "url_citation") sources.set(a.url, { url: a.url, title: a.title || a.url });
        }
      }
    }

    const calls = final.output.filter((i) => i.type === "function_call");
    if (calls.length && final.status === "completed") {
      input.push(...(final.output as Input[]));
      const results = await Promise.all(
        calls.map(async (call): Promise<Input> => {
          const outcome = await req.runTool(call.name, parseArguments(call.arguments));
          return { type: "function_call_output", call_id: call.call_id, output: outcome.content };
        }),
      );
      input.push(...results);
      continue;
    }

    if (sources.size) yield { type: "sources", sources: [...sources.values()].slice(0, 12) };
    const why = final.incomplete_details?.reason;
    yield { type: "finish", reason: why === "max_output_tokens" ? "length" : why === "content_filter" ? "refusal" : "stop" };
    return;
  }
  yield { type: "finish", reason: "tool_limit" };
}

export function parseArguments(json: string): unknown {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {}; // Fails the tool's own validation, which tells the model to try again.
  }
}
