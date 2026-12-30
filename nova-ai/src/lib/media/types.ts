import type { MediaKind, MediaModelOption, MediaModelOptions, MediaTask, Word } from "@/lib/types";

export type MediaProvider = "openai" | "google" | "fal" | "runway" | "elevenlabs" | "higgsfield";

export interface MediaModel {
  id: string;
  provider: MediaProvider;
  name: string;
  description: string;
  kind: MediaKind;
  endpoints: Partial<Record<MediaTask, string>>;
  options: MediaModelOptions;
  min_rank: number;
  setting_ranks: Record<string, number>;
  credits: number;
  factors: Record<string, number>;
  unit: MediaModelOption["unit"];
  price_usd: number | null;
  enabled: boolean;
  sort_order: number;
}

export interface MediaInput {
  role: "image" | "end" | "mask" | "video" | "audio";
  bytes: Uint8Array;
  mime: string;
  /** A short-lived private link, for providers that fetch files themselves. */
  url?: string;
}

export interface MediaRequest {
  task: MediaTask;
  /** The provider's own id for the model or endpoint. */
  endpoint: string;
  prompt: string;
  aspect?: string;
  resolution?: string;
  duration?: number;
  sound?: boolean;
  voice?: string;
  directions?: string;
  speed?: number;
  lyrics?: string;
  instrumental?: boolean;
  /** How performed a line should be, for voices that take audio tags. */
  expressive?: boolean;
  /** How much larger to make a video, and the frames a second to aim for. */
  factor?: number;
  fps?: number;
  /** More than one person can be seen, so the speaker has to be found. */
  group?: boolean;
  inputs: MediaInput[];
}

export interface MediaOutput {
  /** Exactly one of url, bytes or text. */
  url?: string;
  bytes?: Uint8Array;
  text?: string;
  words?: Word[];
}

export type MediaResult =
  | { state: "done"; output: MediaOutput; costUsd?: number }
  | { state: "running"; job: Record<string, string>; progress?: number }
  /** `message` is safe to show people. */
  | { state: "failed"; message: string };

export interface MediaAdapter {
  start(request: MediaRequest): Promise<MediaResult>;
  /** Only for providers that work in the background. */
  poll?(job: Record<string, string>): Promise<MediaResult>;
}
