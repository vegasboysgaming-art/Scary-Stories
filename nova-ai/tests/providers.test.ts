import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { explainProviderError, listProviderModels, streamModel } from "@/lib/ai";
import { saveMemoryTool } from "@/lib/ai/prompt";
import type { GenerateRequest, ProviderEvent } from "@/lib/ai/types";
import type { ModelRow, Provider } from "@/lib/types";
import { requests, startMock } from "./mock-provider";

let server: Server;
beforeAll(async () => {
  server = await startMock(4111);
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
  vi.stubEnv("ANTHROPIC_BASE_URL", "http://127.0.0.1:4111");
  vi.stubEnv("OPENAI_API_KEY", "test");
  vi.stubEnv("OPENAI_BASE_URL", "http://127.0.0.1:4111/v1");
  vi.stubEnv("CUSTOM_AI_API_KEY", "test");
  vi.stubEnv("CUSTOM_AI_BASE_URL", "http://127.0.0.1:4111/v1");
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
beforeEach(() => void (requests.length = 0));

const ids: Record<string, string> = { anthropic: "claude-opus-5-6", openai: "some-model", custom: "some-model" };
const request = (provider: Provider, text: string, extra: Partial<GenerateRequest> = {}): GenerateRequest => ({
  model: { provider, model_id: ids[provider], supports_effort: provider !== "custom", supports_vision: true } as ModelRow,
  systemStable: "Be helpful.",
  systemDynamic: "",
  turns: [{ role: "user", text, files: [] }],
  effort: "medium",
  webSearch: false,
  tools: [],
  runTool: async () => ({ content: "ok" }),
  maxOutputTokens: 4000,
  signal: new AbortController().signal,
  ...extra,
});
async function collect(req: GenerateRequest) {
  const events: ProviderEvent[] = [];
  for await (const e of streamModel(req)) events.push(e);
  const of = <T extends ProviderEvent["type"]>(type: T) => events.filter((e): e is Extract<ProviderEvent, { type: T }> => e.type === type);
  return { events, of, text: of("text").map((e) => e.text).join(""), finish: of("finish")[0]?.reason, usage: of("usage").at(-1)!.usage };
}

describe.each(["anthropic", "openai", "custom"] as Provider[])("%s", (provider) => {
  it("streams in many pieces", async () => {
    const r = await collect(request(provider, "Hello"));
    expect(r.of("text").length).toBeGreaterThan(10);
    expect(r.text).toContain("def greet(name):\n    return");
    expect(r.finish).toBe("stop");
    expect(r.usage).toMatchObject({ inputTokens: 1000, cacheReadTokens: 200, outputTokens: 500 });
  });

  it("runs a tool, sends the result back and adds up both calls", async () => {
    const runTool = vi.fn(async () => ({ content: "saved" }));
    const r = await collect(request(provider, "Please remember that I like tea", { tools: [saveMemoryTool], runTool }));
    expect(runTool).toHaveBeenCalledWith("save_memory", { content: "I like tea" });
    expect(r.text).toBe("Good to know.\n\nDone with the tool.");
    expect(requests).toHaveLength(2);
    expect(r.usage.outputTokens).toBe(1000);
  });

  it("sends images", async () => {
    const files = [{ kind: "image" as const, name: "a.png", mime: "image/png", data: "iVBORw0=" }];
    expect((await collect(request(provider, "What is this?", { turns: [{ role: "user", text: "What is this?", files }] }))).text).toContain("image image/png");
  });

  it("keeps earlier turns", async () => {
    const turns = [
      { role: "user" as const, text: "One", files: [] },
      { role: "assistant" as const, text: "Two", files: [] },
      { role: "user" as const, text: "count turns", files: [] },
    ];
    expect((await collect(request(provider, "", { turns }))).text).toBe("TURNS=3");
  });

  it("stops when asked", async () => {
    const stop = new AbortController();
    let pieces = 0;
    await expect(
      (async () => {
        for await (const e of streamModel(request(provider, "Write slowly", { signal: stop.signal }))) {
          if (e.type === "text" && ++pieces === 5) stop.abort();
        }
        if (stop.signal.aborted) throw new Error("ended after abort");
      })(),
    ).rejects.toThrow();
    expect(pieces).toBeLessThan(20);
  });

  it("explains a rejected key", async () => {
    const error = await collect(request(provider, "bad key")).catch((e) => e);
    expect(explainProviderError(error)).toMatch(/API key/);
  });
  it("lists available models", async () => expect((await listProviderModels(provider))[0].id).toBe("claude-opus-5-6"));
});

describe.each(["anthropic", "openai"] as Provider[])("%s built-in web search", (provider) => {
  it("reports the query, the sources and the cost", async () => {
    const r = await collect(request(provider, "look online", { webSearch: true }));
    expect(r.of("search")[0].query).toBe("nova test");
    expect(r.of("sources")[0].sources).toEqual([{ url: "https://example.com/a", title: "Example source" }]);
    expect(r.usage.webSearches).toBe(1);
  });
});

it("anthropic: reports a refusal and asks for a fallback model", async () => {
  expect((await collect(request("anthropic", "please refuse"))).finish).toBe("refusal");
  expect(requests[0].body.fallbacks).toBe("default");
});
