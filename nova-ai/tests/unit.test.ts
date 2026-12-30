import { describe, expect, it } from "vitest";
import { costOf } from "@/lib/ai";
import { replayable } from "@/lib/ai/providers/anthropic";
import { safeNext } from "@/lib/safe-next";
import { splitPoint } from "@/lib/server/context";
import { parseFile } from "@/lib/server/files";
import { plainText, speechChunks, novaVoice } from "@/lib/speech";
import { latestLeaf, pathTo, siblingsOf } from "@/lib/tree";
import type { ModelRow } from "@/lib/types";

const node = (id: string, parent_id: string | null, at: number) => ({ id, parent_id, created_at: `2026-01-01T00:00:0${at}Z` });

describe("conversation tree", () => {
  // a ── b ── c
  //  └── d (a regenerated answer) ── e
  const tree = [node("a", null, 1), node("b", "a", 2), node("c", "b", 3), node("d", "a", 4), node("e", "d", 5)];
  it("follows one branch only", () => {
    expect(pathTo(tree, "c").map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(pathTo(tree, "e").map((m) => m.id)).toEqual(["a", "d", "e"]);
  });
  it("falls back to the newest branch when the saved position is gone", () => {
    expect(pathTo(tree, "deleted").map((m) => m.id)).toEqual(["a", "d", "e"]);
  });
  it("lists versions in order", () => expect(siblingsOf(tree, tree[3]).map((m) => m.id)).toEqual(["b", "d"]));
  it("finds the end of a branch", () => expect(latestLeaf(tree, "b")).toBe("c"));
  it("survives a cycle", () => expect(pathTo([node("x", "y", 1), node("y", "x", 2)], "x")).toHaveLength(2));
});

describe("long conversations", () => {
  it("keeps everything that fits", () => expect(splitPoint([10, 10], 100)).toBe(0));
  it("summarises the oldest part and keeps the newest", () => expect(splitPoint([50, 30, 20, 10], 100)).toBe(2));
  it("always sends the last message", () => expect(splitPoint([10, 95], 100)).toBe(1));
});

describe("redirects", () => {
  it("stays on this site", () => {
    expect(safeNext("/chat/1")).toBe("/chat/1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", null]) expect(safeNext(bad)).toBe("/chat");
  });
  it("can't be fooled by characters browsers strip", () => {
    for (const bad of ["/\t/evil.com", "/\n/evil.com"]) {
      expect(new URL(safeNext(bad), "https://site.test").host).toBe("site.test");
    }
  });
});

describe("cost", () => {
  const model = { provider: "anthropic", input_price: 4, output_price: 20, cache_read_price: 0.2, cache_write_price: 5 } as ModelRow;
  it("adds tokens, cache and searches", () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 100_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 0, webSearches: 2 };
    expect(costOf(model, usage)).toBeCloseTo(4 + 2 + 0.2 + 0.02);
  });
});

describe("replaying a turn that fell back to another model", () => {
  it("drops the first model's reasoning and unfinished tool calls", () => {
    const content = [
      { type: "thinking", thinking: "a", signature: "s" },
      { type: "text", text: "partial" },
      { type: "tool_use", id: "t1", name: "x", input: {} },
      { type: "fallback" },
      { type: "thinking", thinking: "b", signature: "s" },
      { type: "text", text: "answer" },
    ] as unknown as Parameters<typeof replayable>[0];
    expect(replayable(content).map((b) => b.type)).toEqual(["text", "fallback", "thinking", "text"]);
  });
});

describe("speech", () => {
  it("reads words, not markup", () => expect(plainText("**Hi** [there](http://x.y)\n```js\ncode()\n```")).toBe("Hi there\n Code example."));
  it("splits long text without losing any", () => {
    const text = "One sentence here. ".repeat(60).trim();
    const chunks = speechChunks(text);
    expect(chunks.every((c) => c.length <= 220)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });
  it("copes with text that has no punctuation", () => expect(speechChunks("a".repeat(500)).join("")).toHaveLength(500));
});

describe("uploads are judged by content", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  it("accepts text in any language", async () => expect(await parseFile(bytes("héllo 你好"), "a.csv")).toMatchObject({ kind: "text", text: "héllo 你好" }));
  it("recognises images", async () => expect(await parseFile(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]), "x.txt")).toMatchObject({ kind: "image", mime: "image/png" }));
  it("refuses binaries dressed up as text", async () => {
    await expect(parseFile(new Uint8Array([0x4d, 0x5a, 0, 1, 2]), "notes.txt")).rejects.toThrow(/supported type/);
    await expect(parseFile(new Uint8Array([0x50, 0x4b, 3, 4, 0]), "a.zip")).rejects.toThrow(/supported type/);
  });
  it("refuses empty and damaged files", async () => {
    await expect(parseFile(new Uint8Array(), "a")).rejects.toThrow(/empty/);
    await expect(parseFile(bytes("%PDF-1.4 nonsense"), "a.pdf")).rejects.toThrow(/couldn't be read/);
  });
});

describe("Nova's voice", () => {
  const v = (name: string, lang = "en-US") => ({ name, lang, voiceURI: name });
  it.each([
    ["Windows Edge", [v("Microsoft David"), v("Microsoft Zira"), v("Microsoft Guy Online (Natural)"), v("Microsoft Ava Online (Natural)")], "Microsoft Ava Online (Natural)"],
    ["iPhone", [v("Daniel", "en-GB"), v("Fred"), v("Samantha")], "Samantha"],
    ["Mac with an enhanced voice", [v("Samantha"), v("Alex"), v("Ava (Premium)")], "Ava (Premium)"],
    ["Chrome", [v("Google UK English Male", "en-GB"), v("Google UK English Female", "en-GB")], "Google UK English Female"],
  ])("picks a woman's voice on %s", (_device, voices, expected) => {
    expect(novaVoice(voices, "en-US")?.name).toBe(expected);
  });
  it("never reads in the wrong language or picks a man's voice", () => {
    expect(novaVoice([v("Google UK English Male", "en-GB"), v("Amelie Female", "fr-CA")], "en-US")).toBeUndefined();
  });
});
