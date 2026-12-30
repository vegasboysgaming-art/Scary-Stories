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

export type PlanFeature =
  | "image_edit" | "image_to_video" | "audio_clean" | "sound_effects" | "music" | "image_enhance" | "character_video" | "motion"
  | "video_edit" | "emotions" | "characters" | "story_voices" | "video_enhance" | "voice_design";

/** Where someone stands in the current period. Null limits mean unlimited. */
export interface UsageLimit {
  id: "session" | "week" | "month";
  used: number;
  limit: number;
  resets: string | null;
}

export interface PlanStatus {
  plan: string;
  plan_name: string;
  /** 0 Free, 1 Pro, 2 Creator, 3 Ultra. Administrators have the highest. */
  rank: number;
  /** Credits used or set aside. */
  used: number;
  limit: number | null;
  /** When the limit above refills. Null when nothing has been used yet. */
  resets: string | null;
  /** Every limit the plan has. `used` and `limit` above are the one closest to running out. */
  limits: UsageLimit[];
  storage_used: number;
  storage_limit_mb: number | null;
  features: PlanFeature[];
  max_batch: number;
  max_parallel: number;
  priority: number;
  max_output: number | null;
  period_end: string | null;
  cancels: boolean;
  payment_problem: boolean;
  complimentary: boolean;
  has_billing: boolean;
  /** This is the site owner's account: everything, free, with no limits. */
  owner?: boolean;
}

export interface Plan {
  id: string;
  name: string;
  description: string;
  rank: number;
  /** Credits in any 5-hour session, in a week and in a month. Null means no limit of that kind. */
  session_credits: number | null;
  week_credits: number | null;
  credits: number | null;
  storage_mb: number | null;
  features: PlanFeature[];
  max_batch: number;
  max_parallel: number;
  priority: number;
  max_output: number | null;
  stripe_price_id: string | null;
  enabled: boolean;
}
/** A plan as people see it. `price` is null until it can really be bought. */
export type Offer = Omit<Plan, "stripe_price_id"> & { price: string | null };

/** What the browser is allowed to know about a model. */
export interface ModelOption {
  id: string;
  name: string;
  description: string;
  provider: Provider;
  vision: boolean;
  effort: boolean;
  webSearch: boolean;
  /** The lowest plan that can use it. */
  rank: number;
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
  min_rank: number;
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
  disabled_tools: string[];
  credits_per_usd: number;
  max_running_jobs: number;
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
  disabledTools: string[];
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
  | { type: "done"; status: MessageStatus; note?: string; plan?: PlanStatus; creationId?: string; credits?: number };

/* ── Creative tools ── */

export type CreationKind = "image" | "video" | "audio" | "music" | "document" | "code" | "research" | "edit" | "story";
export type MediaKind = "image" | "video" | "audio" | "music";
export type MediaTask =
  | "generate" | "edit" | "erase" | "erase_prompt" | "remove_background" | "upscale" | "enhance"
  | "text_to_video" | "image_to_video" | "reference_to_video" | "edit_video" | "motion" | "upscale_video" | "remove_video_background" | "lipsync"
  | "speech" | "transcribe" | "isolate" | "sound_effect" | "music";

export interface Creation {
  id: string;
  folder_id: string | null;
  kind: CreationKind;
  tool: string;
  title: string;
  prompt: string;
  status: "queued" | "running" | "ready" | "failed";
  progress: number | null;
  error: string | null;
  provider: string | null;
  model_name: string | null;
  params: Record<string, unknown>;
  mime: string | null;
  bytes: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  /** Set on the pieces of a film. */
  film_id: string | null;
  part: string | null;
  created_at: string;
  updated_at: string;
  /** Only sent when a single creation is opened. */
  content?: unknown;
}

export interface Folder {
  id: string;
  name: string;
}

/** What a provider really accepts for a model. */
export interface MediaModelOptions {
  aspects?: string[];
  resolutions?: string[];
  durations?: number[];
  max_images?: number;
  end_frame?: boolean;
  sound?: boolean;
  lyrics?: "required";
  /** Which set of voices a speech model uses. */
  voices?: "openai" | "eleven" | "eleven_names" | "gemini";
  /** Takes spoken directions as a separate instruction. */
  directions?: boolean;
  /** Takes audio tags such as [whispering] in the text. */
  tags?: boolean;
  /** Can design a new voice from a description. */
  design?: boolean;
  /** The shortest and longest video, when any length in between works. */
  seconds?: [number, number];
}

/** What the browser may know about a media model. `ready` is false when the provider has no key. */
export interface MediaModelOption {
  id: string;
  name: string;
  description: string;
  provider: string;
  kind: MediaKind;
  tasks: MediaTask[];
  options: MediaModelOptions;
  rank: number;
  settingRanks: Record<string, number>;
  credits: number;
  factors: Record<string, number>;
  unit: "item" | "second" | "minute" | "1k_characters";
  sort: number;
  ready: boolean;
}

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Voice {
  id: string;
  name: string;
  detail: string;
}

export interface Pronunciation {
  from: string;
  to: string;
}

export interface Character {
  id: string;
  series_id: string | null;
  name: string;
  narrator: boolean;
  model_id: string;
  voice: string;
  voice_name: string;
  directions: string;
  emotion: string;
  speed: number;
  pitch: number;
  effect: string;
  appearance: string;
  look_id: string | null;
  pronunciations: Pronunciation[];
}

export interface Series {
  id: string;
  name: string;
  notes: string;
}

export interface Post {
  id: string;
  creation_id: string;
  kind: CreationKind;
  mime: string | null;
  width: number | null;
  height: number | null;
  title: string;
  caption: string;
  prompt: string | null;
  model_name: string | null;
  created_at: string;
  handle: string;
  display_name: string;
  likes: number;
  comments: number;
  liked: boolean;
  mine: boolean;
}

export interface PostComment {
  id: string;
  body: string;
  created_at: string;
  handle: string;
  display_name: string;
  mine: boolean;
}

export interface CommunityProfile {
  handle: string;
  display_name: string;
  bio: string;
  followers: number;
  following: number;
  followed: boolean;
  me: boolean;
}
