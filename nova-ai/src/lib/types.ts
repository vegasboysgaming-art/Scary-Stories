export type Provider = "anthropic" | "openai" | "google" | "openrouter" | "custom";
export type Effort = "low" | "medium" | "high";
export type Role = "user" | "assistant";
export type MessageStatus = "streaming" | "complete" | "stopped" | "error";

export interface AttachmentRef {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: "image" | "pdf" | "text";
  pages?: number | null;
}

export interface Source {
  url: string;
  title: string;
}

export interface Message {
  id: string;
  parent_id: string | null;
  role: Role;
  content: string;
  thinking: string;
  attachments: AttachmentRef[];
  sources: Source[];
  memory_ids: string[];
  model_name: string | null;
  status: MessageStatus;
  error: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  updated_at: string;
}

export interface Memory {
  id: string;
  content: string;
  status: "active" | "pending";
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  daily_message_limit: number | null;
  default_model_id: string | null;
  instructions_enabled: boolean;
  about_you: string;
  response_style: string;
  memory_enabled: boolean;
  memory_auto_save: boolean;
  voice_uri: string;
}

export interface PlanStatus {
  plan: "free" | "pro";
  /** Tokens written for this person: ever on Free, this billing period on Pro. */
  used: number;
  limit: number | null;
  period_end: string | null;
  cancels: boolean;
  payment_problem: boolean;
  complimentary: boolean;
  has_billing: boolean;
}

/** What the browser is allowed to know about a model. */
export interface ModelOption {
  id: string;
  name: string;
  description: string;
  provider: Provider;
  vision: boolean;
  effort: boolean;
  webSearch: boolean;
}

export interface ModelRow {
  id: string;
  provider: Provider;
  model_id: string;
  display_name: string;
  description: string;
  enabled: boolean;
  supports_vision: boolean;
  supports_tools: boolean;
  supports_effort: boolean;
  context_window: number;
  max_output_tokens: number;
  input_price: number;
  output_price: number;
  cache_read_price: number;
  cache_write_price: number;
  sort_order: number;
}

export interface AppSettings {
  signups_enabled: boolean;
  maintenance_mode: boolean;
  announcement: string;
  default_model_id: string | null;
  utility_model_id: string | null;
  daily_message_limit: number;
  per_minute_limit: number;
  monthly_budget_usd: number | null;
  free_tokens: number | null;
  pro_tokens_monthly: number | null;
  web_search_enabled: boolean;
  uploads_enabled: boolean;
  sharing_enabled: boolean;
  memory_enabled: boolean;
  system_prompt_extra: string;
}

/** Settings the browser needs in order to show or hide features. */
export interface Features {
  webSearch: boolean;
  uploads: boolean;
  sharing: boolean;
  memory: boolean;
  transcription: boolean;
  announcement: string;
}

/** One line of the newline-delimited JSON stream returned by POST /api/chat. */
export type StreamEvent =
  | { type: "start"; model: string }
  | { type: "text"; text: string }
  | { type: "thinking"; text: string }
  | { type: "status"; status: "thinking" | "searching" | "reading" | "summarizing"; detail?: string }
  | { type: "sources"; sources: Source[] }
  | { type: "memory"; memory: Memory }
  | { type: "title"; title: string }
  | { type: "ping" }
  | { type: "error"; message: string }
  | { type: "done"; status: MessageStatus; note?: string; plan?: PlanStatus };
