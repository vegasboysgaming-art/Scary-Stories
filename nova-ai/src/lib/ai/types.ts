import type { Effort, ModelRow, Source } from "@/lib/types";

export interface TurnFile {
  kind: "image" | "pdf" | "text";
  name: string;
  mime: string;
  /** Base64 contents, present when the file should be sent natively. */
  data?: string;
  /** Extracted text, used for documents or when the model can't take the file itself. */
  text?: string;
}

export interface Turn {
  role: "user" | "assistant";
  text: string;
  files: TurnFile[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required: string[] };
}

export interface ToolOutcome {
  content: string;
  isError?: boolean;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
}

export interface GenerateRequest {
  model: ModelRow;
  /** Stays the same between messages, so providers can cache it. */
  systemStable: string;
  /** Changes from message to message (memories, date). */
  systemDynamic: string;
  turns: Turn[];
  effort: Effort;
  webSearch: boolean;
  tools: ToolDefinition[];
  runTool: (name: string, input: unknown) => Promise<ToolOutcome>;
  maxOutputTokens: number;
  signal: AbortSignal;
}

export type ProviderEvent =
  | { type: "text"; text: string }
  | { type: "thinking"; text: string }
  | { type: "search"; query: string }
  | { type: "sources"; sources: Source[] }
  /** Running totals for the whole request, not increments. */
  | { type: "usage"; usage: Usage }
  | { type: "finish"; reason: "stop" | "length" | "refusal" | "tool_limit" };

/** How many model → tool → model round trips one answer may take. */
export const MAX_STEPS = 8;

export const emptyUsage = (): Usage => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  webSearches: 0,
});

export function fileAsText(file: TurnFile) {
  return `<file name=${JSON.stringify(file.name)}>\n${file.text || "(No readable text was found in this file.)"}\n</file>`;
}
