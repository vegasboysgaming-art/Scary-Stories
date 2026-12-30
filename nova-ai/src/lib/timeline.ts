import { z } from "zod";

/** An edited video: what the editor saves, what films are assembled from, and what gets rendered. Times are in seconds. */
export const ASPECTS = ["16:9", "9:16", "1:1"] as const;
export type FilmAspect = (typeof ASPECTS)[number];

/** Pixel sizes that keep the exact shape, so an upscale lands on a true 1920 × 1080 or 3840 × 2160. */
export const FRAME: Record<FilmAspect, Record<number, [number, number]>> = {
  "16:9": { 480: [864, 486], 720: [1280, 720], 1080: [1920, 1080], 1440: [2560, 1440], 2160: [3840, 2160] },
  "9:16": { 480: [486, 864], 720: [720, 1280], 1080: [1080, 1920], 1440: [1440, 2560], 2160: [2160, 3840] },
  "1:1": { 480: [480, 480], 720: [720, 720], 1080: [1080, 1080], 1440: [1440, 1440], 2160: [2160, 2160] },
};

/** What a file really is, from its measured size. */
export function qualityName(width: number, height: number) {
  const short = Math.min(width, height);
  return short >= 2100 ? "4K" : short >= 1400 ? "1440p" : short >= 1050 ? "1080p" : short >= 700 ? "720p" : short >= 470 ? "480p" : `${short}p`;
}

const seconds = z.number().min(0).max(3600);
const AudioItem = z.object({
  id: z.uuid(),
  title: z.string().max(200).default(""),
  track: z.enum(["voice", "music", "sound"]),
  at: seconds,
  from: seconds.default(0),
  to: seconds,
  volume: z.number().min(0).max(2).default(1),
  fade: z.number().min(0).max(10).default(0),
  loop: z.boolean().default(false),
  tempo: z.number().min(0.5).max(2).default(1),
});
/** Sound on its own, with no picture. */
export const Mix = z.array(AudioItem).min(1, "Add at least one recording.").max(300);
export const Timeline = z.object({
  aspect: z.enum(ASPECTS),
  height: z.union([z.literal(480), z.literal(720), z.literal(1080)]),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
  clips: z
    .array(
      z.object({
        id: z.uuid(),
        kind: z.enum(["video", "image"]),
        title: z.string().max(200).default(""),
        /** Which part of the file is used. */
        from: seconds,
        to: seconds,
        volume: z.number().min(0).max(2).default(1),
        fit: z.enum(["cover", "contain"]).default("cover"),
        look: z.enum(["", "warm", "cool", "mono", "film", "vivid"]).default(""),
        /** How the next clip begins. */
        next: z.enum(["cut", "dissolve", "black", "slide", "wipe"]).default("cut"),
      }),
    )
    .min(1, "Add at least one clip.")
    .max(120),
  audio: z.array(AudioItem).max(300),
  texts: z
    .array(
      z.object({
        text: z.string().min(1).max(400),
        at: seconds,
        to: seconds,
        place: z.enum(["top", "middle", "bottom"]).default("bottom"),
        size: z.enum(["small", "medium", "large"]).default("medium"),
        color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff"),
        box: z.boolean().default(false),
        /** Subtitles can be swapped out as a set. */
        subtitle: z.boolean().default(false),
      }),
    )
    .max(1000),
  /** Quiet constant background, so cuts between shots don't drop to dead silence. */
  roomTone: z.boolean().default(false),
});
export type Timeline = z.infer<typeof Timeline>;
export type Clip = Timeline["clips"][number];
export type AudioItem = z.infer<typeof AudioItem>;

export const TRANSITION = 0.5;
const long = (c: Clip) => Math.max(0.1, c.to - c.from);
/** How long the overlap into the next clip lasts. Never more than a third of either clip. */
export const overlap = (clips: Clip[], i: number) =>
  i >= clips.length - 1 || clips[i].next === "cut" ? 0 : Math.min(TRANSITION, long(clips[i]) / 3, long(clips[i + 1]) / 3);

/** When each clip starts. */
export function starts(clips: Clip[]) {
  let at = 0;
  return clips.map((c, i) => {
    const start = at;
    at += long(c) - overlap(clips, i);
    return start;
  });
}
export const totalSeconds = (clips: Clip[]) => (clips.length ? starts(clips)[clips.length - 1] + long(clips[clips.length - 1]) : 0);

export interface Cue {
  text: string;
  at: number;
  to: number;
}

/** Breaks a spoken line into short captions, timed by how much of the line each one is. */
export function captions(text: string, at: number, to: number, most = 42): Cue[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  let part = "";
  for (const word of words) {
    if (part && (part.length + word.length + 1 > most || /[.!?…]$/.test(part))) {
      parts.push(part);
      part = word;
    } else part = part ? `${part} ${word}` : word;
  }
  if (part) parts.push(part);
  const length = parts.reduce((n, p) => n + p.length, 0) || 1;
  let start = at;
  return parts.map((p) => {
    const cue = { text: p, at: start, to: start + ((to - at) * p.length) / length };
    start = cue.to;
    return cue;
  });
}
