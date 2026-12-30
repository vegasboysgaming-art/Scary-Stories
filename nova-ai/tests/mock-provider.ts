/**
 * TEST ONLY. Stands in for the Anthropic, OpenAI Responses and Chat Completions APIs so the
 * app can be tested without a key or a bill. It rejects requests the real APIs would reject.
 * The app never imports this; it is reached only by pointing a base URL at it.
 */
import { createServer, type ServerResponse } from "node:http";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export const requests: { path: string; body: Json }[] = [];

const SAMPLE = `Here is a **short** answer with a list:

- first
- second

\`\`\`python
def greet(name):
    return f"Hello, {name}"
\`\`\`

| Fruit | Price |
| --- | --- |
| Apple | 1 |

And a formula: \\(a^2 + b^2 = c^2\\).`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const words = (text: string) => text.match(/\S+\s*|\s+/g) ?? [];

interface Plan {
  text: string;
  delay: number;
  tool?: { name: string; input: Json };
  search?: string;
  refusal?: boolean;
  thinking?: string;
}

function plan(prompt: string, facts: { system: string; turns: number; files: string[]; tools: string[]; afterTool: boolean }): Plan {
  const p = prompt.toLowerCase();
  const written = writing(prompt, facts.system);
  if (written) return { text: written, delay: 0 };
  if (p.includes("<message>")) return { text: "Test chat title", delay: 0 };
  if (p.includes("<transcript>")) return { text: "SUMMARY: the user said their code word is marmalade.", delay: 0 };
  if (facts.afterTool) return { text: "Done with the tool.", delay: 5 };
  if (p.includes("show system")) return { text: `SYSTEM[${facts.system}]`, delay: 0 };
  if (p.includes("count turns")) return { text: `TURNS=${facts.turns}`, delay: 0 };
  if (p.includes("please refuse")) return { text: "", delay: 0, refusal: true };
  if (p.includes("remember that") && facts.tools.includes("save_memory")) {
    return { text: "Good to know.", delay: 5, tool: { name: "save_memory", input: { content: prompt.split(/remember that /i)[1].slice(0, 200) } } };
  }
  if (p.includes("look online") && facts.tools.includes("web_search")) return { text: "Found it online.", delay: 5, search: "nova test" };
  if (facts.files.length) return { text: `FILES[${facts.files.join("; ")}]`, delay: 5 };
  if (p.includes("slowly")) return { text: Array.from({ length: 400 }, (_, i) => `word${i}`).join(" "), delay: 40, thinking: "Taking it slowly." };
  return { text: SAMPLE, delay: 12, thinking: "Working out a short answer." };
}

/** Answers for the writing tools, recognised by their instructions. */
function writing(prompt: string, system: string): string | null {
  const seconds = Number(/about (\d+) seconds/.exec(system)?.[1] ?? 30);
  // Stands in for judgement: "breaks:hate" gets that verdict.
  if (system.startsWith("You check requests")) return prompt.includes("checker mumbles") ? "Hmm, hard to say" : (/breaks:(\w+)/.exec(prompt)?.[1] ?? "OK");
  if (system.startsWith("You are a film writer")) {
    if (prompt.includes("please refuse")) return null;
    return `Here you go:\n${JSON.stringify({
      title: "The Bakery Door", logline: "Two friends find a door that wasn't there.", script: "INT. BAKERY. MAYA: Did you hear that? THEO: Hear what?", look: "Warm morning light, soft shadows.", music: "Soft piano, slow strings.",
      characters: [
        { name: "Maya", appearance: "a woman of about thirty with short dark curly hair, brown eyes and a green apron", personality: "curious", category: "female" },
        { name: "Theo", appearance: "a tall man of about forty with a grey beard and a blue jumper", personality: "cautious", category: "male" },
      ],
      narrator: { category: "narrator" }, places: [{ name: "Bakery", description: "a small bakery at dawn with wooden shelves" }, { name: "Alley", description: "a narrow brick alley behind the bakery" }],
    })}`;
  }
  if (system.startsWith("You are a director")) {
    const n = Math.max(2, Math.round(seconds / 6));
    return JSON.stringify({
      scenes: Array.from({ length: n }, (_, i) => ({
        title: `Shot ${i + 1}`, seconds: 6, characters: i % 3 === 2 ? ["Maya", "Theo"] : [i % 2 ? "Theo" : "Maya"], place: i % 4 === 3 ? "Alley" : "Bakery", positions: "Maya on the left, Theo on the right", shot: i ? "Close-up" : "Wide shot", move: "slow push in",
        action: "They look at the old door and then at each other.", expressions: "wide eyes", lighting: "warm window light", sounds: i % 2 ? "quiet bakery, a clock ticking" : "", next: i === n - 2 ? "dissolve" : "cut",
        lines: i === 0 ? [{ speaker: "narrator", text: "It started with a door.", emotion: "calm", pause: 0.4 }] : [{ speaker: i % 2 ? "Theo" : "Maya", text: i % 2 ? "That door was never there before." : "Then who opened it?", emotion: "nervous", pause: 0.3 }],
      })),
    });
  }
  if (system.startsWith("You turn a script into a recording plan")) {
    return JSON.stringify({
      characters: [{ name: "Narrator", narrator: true, about: "tells the story", category: "young" }, { name: "Sam", narrator: false, about: "a nervous boy", category: "young" }, { name: "Mr Hill", narrator: false, about: "a stern old man", category: "older" }],
      lines: [
        { speaker: "Narrator", text: "Sam knew the rule about the gate.", emotion: "", pause: 0.5, sound: "" }, { speaker: "Sam", text: "I only looked at it.", emotion: "nervous", pause: 0.3, sound: "a gate creaking" },
        { speaker: "Mr Hill", text: "Looking is how it starts.", emotion: "serious", pause: 0.8, sound: "" },
      ],
    });
  }
  if (system.startsWith("You write scripts for narrated videos")) return "NARRATOR: Sam knew the rule about the gate.\nSAM (nervous): I only looked at it.\n[SOUND: a gate creaking]\nMR HILL: Looking is how it starts.";
  if (system.startsWith("You improve prompts")) return "A lighthouse at dusk in heavy rain, warm lamp light on wet stone, low wide angle, film grain.";
  if (system.startsWith("You are the coding partner")) {
    return system.includes("Roblox")
      ? "Here is a coin script.\n```luau path=src/server/Coins.server.luau\nlocal Players = game:GetService(\"Players\")\nPlayers.PlayerAdded:Connect(function(player)\n\tprint(player.Name)\nend)\n```\nPut it in ServerScriptService."
      : "I made a counter.\n```html path=index.html\n<!doctype html><title>Counter</title><button id=\"b\">Clicked 0</button><script src=\"app.js\"></script>\n```\n```js path=app.js\nlet n = 0;\nconst b = document.getElementById('b');\nb.onclick = () => { b.textContent = 'Clicked ' + ++n; };\n```\nClick the button to check it.";
  }
  if (system.startsWith("You help write and edit a document")) return "# A better title\n\nThis is the **new** text.\n\n- one\n- two";
  return null;
}

class Invalid extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
const must = (ok: unknown, message: string) => {
  if (!ok) throw new Invalid(message);
};
const onlyKeys = (o: Json, keys: string[], where: string) => {
  for (const k of Object.keys(o)) must(keys.includes(k), `${where}: unexpected field ${k}`);
};
const simulated = (prompt: string) => {
  if (/bad key/i.test(prompt)) throw new Invalid("invalid x-api-key", 401);
  if (/provider down/i.test(prompt)) throw new Invalid("internal error", 500);
};

/* ── Anthropic Messages ── */

async function anthropic(body: Json, headers: Json, res: ServerResponse) {
  must(headers["x-api-key"] || headers.authorization?.startsWith("Bearer "), "an API key is required");
  must(headers["anthropic-version"], "anthropic-version header is required");
  onlyKeys(body, ["model", "max_tokens", "system", "messages", "cache_control", "tools", "container", "thinking", "output_config", "fallbacks", "stream"], "body");
  must(body.stream === true && Number.isInteger(body.max_tokens), "stream and max_tokens are required");
  if (body.thinking) {
    onlyKeys(body.thinking, ["type", "display"], "thinking");
    must(body.thinking.type === "adaptive", "thinking.type must be adaptive");
  }
  if (body.fallbacks) must(String(headers["anthropic-beta"]).includes("server-side-fallback-2026-07-01"), "fallbacks needs its beta header");
  must(body.messages[0]?.role === "user" && body.messages.at(-1).role === "user", "must start and end with a user message");
  let signature = 0;
  body.messages.forEach((m: Json, i: number) => {
    must(i === 0 || body.messages[i - 1].role !== m.role, "roles must alternate");
    const blocks = typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content;
    must(blocks.length, "content must not be empty");
    for (const b of blocks) {
      if (b.type === "text") must(b.text.trim(), "text content blocks must be non-empty");
      if (b.type === "thinking") must(b.signature === `sig-${b.thinking.length}` && ++signature, "thinking blocks must be unchanged");
      if (b.type === "image") must(/^image\/(png|jpeg|gif|webp)$/.test(b.source.media_type) && b.source.data, "bad image");
    }
    const uses = blocks.filter((b: Json) => b.type === "tool_use");
    if (uses.length) {
      const results = (body.messages[i + 1]?.content ?? []).filter((b: Json) => b.type === "tool_result");
      must(uses.every((u: Json) => results.some((r: Json) => r.tool_use_id === u.id)), "tool_use without tool_result");
    }
  });
  const last = body.messages.at(-1).content;
  const blocks: Json[] = typeof last === "string" ? [{ type: "text", text: last }] : last;
  const prompt = blocks.filter((b) => b.type === "text").at(-1)?.text ?? "";
  simulated(prompt);
  const p = plan(prompt, {
    system: body.system.map((s: Json) => s.text).join("\n"),
    turns: body.messages.length,
    tools: (body.tools ?? []).map((t: Json) => t.name),
    afterTool: blocks.some((b) => b.type === "tool_result"),
    files: blocks.flatMap((b) => {
      if (b.type === "image") return [`image ${b.source.media_type}`];
      if (b.type === "document") return [`document ${b.title}`];
      const file = b.type === "text" && /^<file name="(.+?)">\n([\s\S]*?)\n<\/file>/.exec(b.text);
      return file ? [`text ${file[1]}: ${file[2].slice(0, 80)}`] : [];
    }),
  });

  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const send = (e: Json) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  let index = 0;
  const block = async (start: Json, deltas: Json[], delay = 0) => {
    send({ type: "content_block_start", index, content_block: start });
    for (const delta of deltas) {
      if (res.destroyed) return;
      send({ type: "content_block_delta", index, delta });
      if (delay) await sleep(delay);
    }
    send({ type: "content_block_stop", index });
    index++;
  };
  const usage = { input_tokens: 1000, cache_read_input_tokens: 200, cache_creation_input_tokens: 0, output_tokens: 1 };
  send({ type: "message_start", message: { id: "msg_test", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage } });
  if (p.thinking && body.thinking) {
    await block({ type: "thinking", thinking: "", signature: "" }, [
      { type: "thinking_delta", thinking: p.thinking },
      { type: "signature_delta", signature: `sig-${p.thinking.length}` },
    ]);
  }
  if (p.search) {
    await block({ type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: {} }, [
      { type: "input_json_delta", partial_json: JSON.stringify({ query: p.search }) },
    ]);
    await block({ type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: "https://example.com/a", title: "Example source", encrypted_content: "x", page_age: null }] }, []);
  }
  const deltas: Json[] = words(p.text).map((text) => ({ type: "text_delta", text }));
  if (p.search) deltas.push({ type: "citations_delta", citation: { type: "web_search_result_location", url: "https://example.com/a", title: "Example source", cited_text: "x", encrypted_index: "x" } });
  if (deltas.length) await block({ type: "text", text: "" }, deltas, p.delay);
  if (p.tool) await block({ type: "tool_use", id: "toolu_1", name: p.tool.name, input: {} }, [{ type: "input_json_delta", partial_json: JSON.stringify(p.tool.input) }]);
  send({
    type: "message_delta",
    delta: { stop_reason: p.refusal ? "refusal" : p.tool ? "tool_use" : "end_turn", stop_sequence: null },
    usage: { ...usage, output_tokens: 500, ...(p.search ? { server_tool_use: { web_search_requests: 1 } } : {}) },
  });
  send({ type: "message_stop" });
  res.end();
}

/* ── OpenAI Responses ── */

async function responses(body: Json, headers: Json, res: ServerResponse) {
  must(headers.authorization?.startsWith("Bearer "), "missing key");
  onlyKeys(body, ["model", "instructions", "input", "stream", "store", "max_output_tokens", "tools", "reasoning", "include"], "body");
  must(body.store === false, "store must be false in this app");
  for (const item of body.input) {
    if (item.type === "reasoning") must(item.encrypted_content, "reasoning items need encrypted_content when store is false");
    if (item.type === "function_call_output") must(body.input.some((x: Json) => x.type === "function_call" && x.call_id === item.call_id), "orphan output");
  }
  const last = body.input.at(-1);
  const parts: Json[] = Array.isArray(last.content) ? last.content : [];
  const prompt = parts.filter((c) => c.type === "input_text").at(-1)?.text ?? "";
  simulated(prompt);
  const p = plan(prompt, {
    system: body.instructions,
    turns: body.input.length,
    tools: (body.tools ?? []).map((t: Json) => t.name ?? t.type),
    afterTool: last.type === "function_call_output",
    files: parts.flatMap((c) => (c.type === "input_image" ? [`image ${c.image_url.slice(5, 14)}`] : c.type === "input_file" ? [`document ${c.filename}`] : [])),
  });
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  let n = 0;
  const send = (e: Json) => res.write(`event: ${e.type}\ndata: ${JSON.stringify({ ...e, sequence_number: n++ })}\n\n`);
  const output: Json[] = [];
  if (body.reasoning) output.push({ type: "reasoning", id: "rs_1", summary: [], encrypted_content: "enc" });
  if (p.search) {
    const item = { type: "web_search_call", id: "ws_1", status: "completed", action: { type: "search", query: p.search } };
    output.push(item);
    send({ type: "response.output_item.done", output_index: 0, item });
  }
  for (const delta of words(p.text)) {
    if (res.destroyed) return;
    send({ type: "response.output_text.delta", item_id: "m1", output_index: 0, content_index: 0, delta });
    if (p.delay) await sleep(p.delay);
  }
  output.push({
    type: "message", id: "m1", role: "assistant", status: "completed",
    content: [{ type: "output_text", text: p.text, annotations: p.search ? [{ type: "url_citation", url: "https://example.com/a", title: "Example source", start_index: 0, end_index: 1 }] : [] }],
  });
  if (p.tool) output.push({ type: "function_call", id: "fc_1", call_id: "call_1", name: p.tool.name, arguments: JSON.stringify(p.tool.input), status: "completed" });
  send({ type: "response.completed", response: { id: "r1", status: "completed", output, usage: { input_tokens: 1200, input_tokens_details: { cached_tokens: 200 }, output_tokens: 500, total_tokens: 1700 } } });
  res.end();
}

/* ── Chat Completions ── */

async function completions(body: Json, headers: Json, res: ServerResponse) {
  must(headers.authorization?.startsWith("Bearer "), "missing key");
  onlyKeys(body, ["model", "messages", "stream", "stream_options", "max_tokens", "tools", "reasoning_effort"], "body");
  must(body.messages[0].role === "system", "system first");
  body.messages.forEach((m: Json, i: number) => {
    if (m.role === "tool") must(body.messages.slice(0, i).some((x: Json) => x.tool_calls?.some((c: Json) => c.id === m.tool_call_id && c.extra_content?.google?.thought_signature === "keep")), "tool call lost its signature");
  });
  const last = body.messages.at(-1);
  const parts: Json[] = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content;
  const prompt = parts.filter((c) => c.type === "text").at(-1)?.text ?? "";
  simulated(prompt);
  const p = plan(prompt, {
    system: body.messages[0].content,
    turns: body.messages.length - 1,
    tools: (body.tools ?? []).map((t: Json) => t.function.name),
    afterTool: last.role === "tool",
    files: parts.flatMap((c) => (c.type === "image_url" ? [`image ${c.image_url.url.slice(5, 14)}`] : [])),
  });
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const send = (delta: Json, finish: string | null = null) =>
    res.write(`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
  for (const content of words(p.text)) {
    if (res.destroyed) return;
    send({ content });
    if (p.delay) await sleep(p.delay);
  }
  if (p.tool) {
    const args = JSON.stringify(p.tool.input);
    send({ tool_calls: [{ index: 0, id: "call_9", type: "function", function: { name: p.tool.name, arguments: args.slice(0, 5) }, extra_content: { google: { thought_signature: "keep" } } }] });
    send({ tool_calls: [{ index: 0, function: { arguments: args.slice(5) } }] });
  }
  send({}, p.refusal ? "content_filter" : p.tool ? "tool_calls" : "stop");
  res.write(`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: body.model, choices: [], usage: { prompt_tokens: 1200, completion_tokens: 500, total_tokens: 1700, prompt_tokens_details: { cached_tokens: 200 } } })}\n\n`);
  res.end("data: [DONE]\n\n");
}

export function startMock(port: number) {
  const server = createServer(async (req, res) => {
    const path = (req.url ?? "").split("?")[0];
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    try {
      if (path === "/__requests") return void res.end(JSON.stringify(requests));
      if (path.endsWith("/models")) return void res.setHeader("Content-Type", "application/json").end(JSON.stringify({ object: "list", data: [{ id: "claude-opus-5-6", type: "model", display_name: "Claude Opus 5.6", created_at: "2026-01-01T00:00:00Z", created: 1, object: "model" }], has_more: false }));
      const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
      requests.push({ path, body });
      if (path.endsWith("/v1/messages")) await anthropic(body, req.headers, res);
      else if (path.endsWith("/responses")) await responses(body, req.headers, res);
      else if (path.endsWith("/chat/completions")) await completions(body, req.headers, res);
      else throw new Invalid(`no route ${path}`, 404);
    } catch (error) {
      const status = error instanceof Invalid ? error.status : 500;
      if (!(error instanceof Invalid)) console.error(error);
      else if (status === 400) console.error(`[mock] 400 ${path}: ${error.message}`);
      if (!res.headersSent) res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ type: "error", error: { type: "error", message: (error as Error).message } }));
    }
  });
  return new Promise<typeof server>((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (process.argv[1]?.endsWith("mock-provider.ts")) {
  void startMock(Number(process.argv[2] ?? 4010)).then(() => console.log("mock provider ready"));
}
