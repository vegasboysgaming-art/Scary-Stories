import "server-only";
import { z } from "zod";
import type { Source } from "@/lib/types";
import type { ToolDefinition } from "./types";

/** Offered to models whose provider has no search tool of its own. */
export const webSearchTool: ToolDefinition = {
  name: "web_search",
  description:
    "Search the web for current information. Use it for recent events, prices, schedules, or facts that may have changed. Cite the pages you rely on as markdown links.",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "A focused search query" } },
    required: ["query"],
  },
};

const Input = z.object({ query: z.string().min(1).max(400) });
const Reply = z.object({
  results: z.array(z.object({ title: z.string(), url: z.string(), content: z.string() })),
});

export async function searchWeb(input: unknown, signal: AbortSignal): Promise<{ text: string; sources: Source[] }> {
  const { query } = Input.parse(input);
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
    body: JSON.stringify({ query, max_results: 6 }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  if (!response.ok) throw new Error(`Web search failed with status ${response.status}`);
  const { results } = Reply.parse(await response.json());
  return {
    text: results.length
      ? results.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.content}`).join("\n\n")
      : "No results found.",
    sources: results.map((r) => ({ url: r.url, title: r.title })),
  };
}
