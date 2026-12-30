import { z } from "zod";
import { ASPECTS, captions, FRAME, starts, totalSeconds, type Clip, type Timeline } from "./timeline";
import { creditCost, eligible, rankFor } from "./plans";
import type { MediaModelOption, MediaTask, PlanStatus } from "./types";
import { EMOTIONS, type VoiceChoice } from "./voices";

/** The film engine's plan: what a story is made of, which pieces it needs, what they cost and what depends on what. */

export const FILM_LENGTHS = [15, 30, 60, 90, 120, 180, 240, 300];
export const FILM_STYLES: Record<string, { name: string; look: string }> = {
  cinematic: { name: "Cinematic", look: "Photorealistic live-action film still quality: real skin texture, natural eyes and hair, shallow depth of field, motivated warm key light, soft shadows, subtle film grain." },
  documentary: { name: "Documentary", look: "Photorealistic documentary footage: available light, natural colour, handheld but steady, unposed people." },
  noir: { name: "Noir thriller", look: "Photorealistic neo-noir film: hard side light, deep shadows, wet streets, cool colour with warm practical lamps." },
  golden: { name: "Golden hour", look: "Photorealistic drama shot at golden hour: low warm sun, long shadows, gentle lens flare, soft skin tones." },
  animated: { name: "3D animation", look: "Original stylised 3D animated feature: expressive faces, soft global illumination, rich materials." },
  blocks: { name: "Block-world animation", look: "Original toy-like block-world animation: simple blocky characters, bright plastic materials, soft shadows, playful town sets." },
};

export const FilmSettings = z.object({
  seconds: z.number().int().min(15).max(300).default(90),
  aspect: z.enum(ASPECTS).default("16:9"),
  style: z.string().max(40).default("cinematic"),
  /** The finished size to aim for. */
  output: z.enum(["480p", "720p", "1080p", "1440p", "4K"]).default("480p"),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(24),
  music: z.boolean().default(true),
  sounds: z.boolean().default(true),
  subtitles: z.boolean().default(false),
  /** Stop once the first pass is ready, before any voices or lip sync are made. */
  pause: z.boolean().default(false),
  videoModel: z.string().max(60).optional(),
});
export type FilmSettings = z.infer<typeof FilmSettings>;

const key = z.string().regex(/^[a-z0-9_-]{1,40}$/);
const words = (max: number) => z.string().trim().max(max);
export const Story = z.object({
  title: words(120).min(1),
  logline: words(500).default(""),
  /** Light, colour and mood shared by every shot. */
  look: words(600).default(""),
  music: words(400).default(""),
  characters: z
    .array(
      z.object({
        id: key,
        name: words(60).min(1),
        appearance: words(1000).min(1),
        personality: words(400).default(""),
        category: words(20).default("male"),
        voice: z.custom<VoiceChoice>().optional(),
        /** A saved character, or a picture to use as they are. */
        savedId: z.uuid().optional(),
        lookId: z.uuid().optional(),
      }),
    )
    .max(8),
  narrator: z.object({ category: words(20).default("narrator"), voice: z.custom<VoiceChoice>().optional(), savedId: z.uuid().optional() }).default({ category: "narrator" }),
  places: z.array(z.object({ id: key, name: words(80), description: words(800).min(1) })).max(12),
  scenes: z
    .array(
      z.object({
        id: key,
        title: words(120).default(""),
        seconds: z.number().min(3).max(15),
        characters: z.array(key).max(4).default([]),
        place: key.or(z.literal("")).default(""),
        positions: words(400).default(""),
        shot: words(120).default(""),
        move: words(120).default(""),
        action: words(900).default(""),
        expressions: words(300).default(""),
        lighting: words(200).default(""),
        sounds: words(250).default(""),
        next: z.enum(["cut", "dissolve", "black"]).default("cut"),
        lines: z
          .array(z.object({ id: key, speaker: key, text: words(400).min(1), emotion: z.enum(["", ...EMOTIONS]).catch("").default(""), pause: z.number().min(0).max(3).default(0.3) }))
          .max(5)
          .default([]),
      }),
    )
    .min(1)
    .max(60),
});
export type Story = z.infer<typeof Story>;
export type Scene = Story["scenes"][number];
export type Line = Scene["lines"][number];
export const NARRATOR = "narrator";

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);

/** Turns the model's answer into a sound story: stable ids, one on-screen speaker per shot, and no missing people or places. */
export function tidyStory(raw: unknown, wantedSeconds: number, maxShot = 10): Story {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const r = raw as any;
  const ids = (list: any[], prefix: string) => {
    const seen = new Set<string>([NARRATOR]);
    return (Array.isArray(list) ? list : []).map((x, i) => {
      let id = slug(String(x?.id ?? x?.name ?? "")) || `${prefix}${i + 1}`;
      while (seen.has(id)) id = `${prefix}${i + 1}-${seen.size}`;
      seen.add(id);
      return { ...x, id };
    });
  };
  const characters = ids(r.characters?.filter((c: any) => slug(String(c?.name ?? "")) !== NARRATOR), "person").slice(0, 8);
  const places = ids(r.places, "place").slice(0, 12);
  const find = (list: any[], ref: unknown) => {
    const s = slug(String(ref ?? ""));
    return list.find((x) => x.id === s || slug(String(x.name ?? "")) === s)?.id as string | undefined;
  };
  let made = 0;
  const scenes = (Array.isArray(r.scenes) ? r.scenes : []).flatMap((s: any) => {
    const lines = (Array.isArray(s.lines) ? s.lines : [])
      .map((l: any) => ({ ...l, id: `l${++made}`, speaker: find(characters, l.speaker) ?? NARRATOR, text: String(l.text ?? "").trim().slice(0, 400) }))
      .filter((l: any) => l.text);
    const present = [...new Set([...(s.characters ?? []).map((c: unknown) => find(characters, c)), ...lines.map((l: any) => l.speaker)].filter((c) => c && c !== NARRATOR))].slice(0, 4);
    const base = { ...s, characters: present, place: find(places, s.place) ?? places[0]?.id ?? "", next: ["cut", "dissolve", "black"].includes(s.next) ? s.next : "cut" };
    // Two people talking in one shot becomes shot and reverse shot, so only one mouth ever moves.
    const groups: any[][] = [];
    for (const line of lines) {
      const last = groups.at(-1);
      const speaker = last?.find((l) => l.speaker !== NARRATOR)?.speaker;
      if (!last || (line.speaker !== NARRATOR && speaker && speaker !== line.speaker) || last.length >= 5) groups.push([line]);
      else last.push(line);
    }
    if (groups.length < 2) return [{ ...base, lines, seconds: Number(s.seconds) || 5 }];
    return groups.map((g, i) => {
      const who = characters.find((c) => c.id === g.find((l) => l.speaker !== NARRATOR)?.speaker);
      return {
        ...base, lines: g, seconds: (Number(s.seconds) || 5) / groups.length, next: i === groups.length - 1 ? base.next : "cut",
        shot: i === 0 ? base.shot : `Reverse shot, close-up of ${who?.name ?? "the speaker"}`,
      };
    });
  });
  // Every shot lasts long enough for its lines, and the whole film comes out close to the length that was asked for.
  const spare = scenes.map((s: any) => Math.max(4, speechSeconds(s.lines) + 0.6));
  const asked = scenes.reduce((sum: number, s: any) => sum + s.seconds, 0) || 1;
  const timed = scenes.map((s: any, i: number) => Math.min(maxShot, Math.max(spare[i], Math.round((s.seconds * wantedSeconds) / asked))));
  for (let i = 0, stuck = 0; stuck < timed.length; i = (i + 1) % timed.length) {
    const off = wantedSeconds - timed.reduce((a: number, b: number) => a + b, 0);
    if (Math.abs(off) < 1) break;
    if (off > 0 ? timed[i] + 1 <= maxShot : timed[i] - 1 >= spare[i]) {
      timed[i] += Math.sign(off);
      stuck = 0;
    } else stuck++;
  }
  return Story.parse({
    ...r, characters, places,
    narrator: { category: r.narrator?.category ?? "narrator" },
    scenes: scenes.slice(0, 60).map((s: any, i: number) => ({ ...s, id: `s${i + 1}`, seconds: Math.round(timed[i]) })),
  });
}

/** A fair guess at how long lines take to say, at about 2.6 words a second. */
export const speechSeconds = (lines: { text: string; pause?: number }[]) =>
  lines.reduce((sum, l) => sum + Math.max(0.6, l.text.split(/\s+/).filter(Boolean).length / 2.6) + (l.pause ?? 0.3), 0);

export interface Placed {
  id: string;
  at: number;
  to: number;
}

/** Fits real recordings into a shot: a small lead-in, the written pauses, a little faster if tight, and a longer shot if that isn't enough. */
export function layOut(lines: { id: string; seconds: number; pause: number }[], shot: number): { seconds: number; tempo: number; lines: Placed[] } {
  const lead = 0.25;
  const pauses = lines.slice(0, -1).reduce((s, l) => s + l.pause, 0);
  const spoken = lines.reduce((s, l) => s + l.seconds, 0);
  const room = shot - lead - 0.25 - pauses;
  const tempo = Math.min(1.12, Math.max(1, room > 0 ? spoken / room : 1.12));
  let at = lead;
  const placed = lines.map((l) => {
    const cue = { id: l.id, at, to: at + l.seconds / tempo };
    at = cue.to + l.pause;
    return cue;
  });
  const end = placed.at(-1)?.to ?? 0;
  return { seconds: Math.round(Math.max(shot, end + 0.25) * 1000) / 1000, tempo, lines: placed };
}

// ───────────────────────────────── The pieces ─────────────────────────────────

export const STAGES = [
  ["story", "Writing the story"], ["storyboard", "Building the storyboard"], ["cast", "Creating the characters"], ["scenes", "Generating scenes"],
  ["voices", "Generating voices"], ["sync", "Synchronising dialogue"], ["sounds", "Adding sound and music"], ["cut", "Assembling the film"],
  ["upscale", "Upscaling"], ["final", "Final export"],
] as const;
export type Stage = (typeof STAGES)[number][0];

export interface Piece {
  part: string;
  stage: Stage;
  label: string;
  /** Pieces that must be ready first. */
  needs: string[];
  /** Null for work done here, which is free. */
  model: MediaModelOption | null;
  task: MediaTask | "shot" | "preview" | "cut" | "final";
  resolution?: string;
  seconds?: number;
  aspect?: string;
  credits: number;
  factor?: number;
  /** The film can finish without it. */
  optional?: boolean;
}

export interface Methods {
  image: MediaModelOption;
  imageSize?: string;
  frame?: MediaModelOption;
  video: MediaModelOption;
  /** How scenes keep characters the same: from their pictures, from a composed first frame, or only from words. */
  way: "reference_to_video" | "image_to_video" | "text_to_video";
  videoSize?: string;
  speech: MediaModelOption;
  /** Every voice model on the plan. A saved voice always uses its own. */
  voices: MediaModelOption[];
  lips?: MediaModelOption;
  sound?: MediaModelOption;
  music?: MediaModelOption;
  upscale?: MediaModelOption;
}

const SIZES = ["480p", "720p", "1080p", "1440p", "4K"] as const;
export const heightOf = (name: string) => ({ "480p": 480, "720p": 720, "1080p": 1080, "1440p": 1440, "4K": 2160 })[name] ?? 480;

/** The best connected provider for each job on this plan. Null with a reason when a film can't be made yet. */
export function chooseMethods(models: MediaModelOption[], plan: PlanStatus, settings: FilmSettings): { methods: Methods | null; missing: string[] } {
  const best = (task: MediaTask, fits: (m: MediaModelOption) => boolean = () => true) => eligible(models, task, plan).filter(fits);
  const shape = (m: MediaModelOption) => !m.options.aspects || m.options.aspects.includes(settings.aspect);
  const missing: string[] = [];
  const image = best("generate")[0];
  const frame = best("edit")[0];
  const speech = best("speech")[0];
  const asked = models.find((m) => m.id === settings.videoModel && m.ready && m.rank <= plan.rank);
  const lengths = (m: MediaModelOption) => Boolean(m.options.seconds);
  let video: MediaModelOption | undefined;
  let way: Methods["way"] = "text_to_video";
  for (const task of ["reference_to_video", "image_to_video", "text_to_video"] as const) {
    if (task === "image_to_video" && !frame) continue;
    const list = best(task, (m) => shape(m) && lengths(m));
    video = asked ? list.find((m) => m.id === asked.id) : list[0];
    if (video) {
      way = task;
      break;
    }
  }
  if (!image) missing.push("an image model");
  if (!video) missing.push("a video model");
  if (!speech) missing.push("a voice model");
  if (!image || !video || !speech) return { methods: null, missing };
  return {
    missing,
    methods: {
      image, imageSize: image.options.resolutions?.[0], frame, video, way, videoSize: video.options.resolutions?.[0], speech, voices: best("speech"), lips: best("lipsync")[0],
      sound: settings.sounds ? best("sound_effect")[0] : undefined, music: settings.music ? best("music", (m) => m.options.lyrics !== "required")[0] : undefined,
      upscale: best("upscale_video")[0],
    },
  };
}

/** The sizes this plan can really finish a film in with what is connected. */
export function filmOutputs(m: Methods, rank: number): string[] {
  const native = heightOf(m.videoSize ?? "720p");
  const upscaled = (m.upscale?.options.resolutions ?? []).filter((r) => rankFor(m.upscale!, { resolution: r }) <= rank);
  return SIZES.filter((s) => heightOf(s) === native || (heightOf(s) > native && upscaled.includes(s)));
}

/** The longest single shot this plan allows with the model. */
export function longestShot(m: MediaModelOption, rank: number) {
  const top = Math.min(10, m.options.seconds?.[1] ?? 10);
  for (let s = top; s > 4; s--) if (rankFor(m, { duration: s, resolution: m.options.resolutions?.[0] }) <= rank) return s;
  return 4;
}

export const voiceOf = (story: Story, line: { speaker: string }) => (line.speaker === NARRATOR ? story.narrator.voice : story.characters.find((c) => c.id === line.speaker)?.voice);

/** Every piece of a film, in order. The estimate and the work itself both come from this list. */
export function filmPieces(story: Story, settings: FilmSettings, m: Methods): Piece[] {
  const pieces: Piece[] = [];
  const add = (p: Omit<Piece, "credits" | "needs"> & { needs?: string[]; characters?: number }) => {
    const { characters, ...rest } = p;
    pieces.push({ ...rest, needs: p.needs ?? [], credits: p.model ? creditCost(p.model, { resolution: p.resolution, duration: p.seconds, characters }) : 0 });
  };
  const wide = m.image.options.aspects?.includes(settings.aspect) ? settings.aspect : m.image.options.aspects?.includes("3:2") ? (settings.aspect === "9:16" ? "2:3" : settings.aspect === "1:1" ? "1:1" : "3:2") : undefined;
  const used = new Set(story.scenes.flatMap((s) => s.characters));
  // Pictures only help when the video model can use them.
  const pictures = m.way !== "text_to_video";
  if (pictures) {
    for (const c of story.characters) if (used.has(c.id) && !c.lookId) add({ part: `character:${c.id}`, stage: "cast", label: c.name, model: m.image, task: "generate", resolution: m.imageSize, aspect: m.image.options.aspects?.includes("3:4") ? "3:4" : "2:3" });
    for (const p of story.places) if (story.scenes.some((s) => s.place === p.id)) add({ part: `place:${p.id}`, stage: "cast", label: p.name, model: m.image, task: "generate", resolution: m.imageSize, aspect: wide });
  }
  const looks = (s: Scene) => (pictures ? [...s.characters.filter((c) => !story.characters.find((x) => x.id === c)?.lookId).map((c) => `character:${c}`), ...(s.place ? [`place:${s.place}`] : [])] : []);
  story.scenes.forEach((s, i) => {
    const label = `Scene ${i + 1}`;
    if (m.way === "image_to_video") {
      const aspects = m.frame!.options.aspects ?? [];
      add({ part: `frame:${s.id}`, stage: "scenes", label: `${label} first frame`, model: m.frame!, task: "edit", needs: looks(s), resolution: m.frame!.options.resolutions?.[0], aspect: aspects.includes(settings.aspect) ? settings.aspect : settings.aspect === "9:16" ? "2:3" : settings.aspect === "1:1" ? "1:1" : "3:2" });
    }
    add({ part: `scene:${s.id}`, stage: "scenes", label, model: m.video, task: m.way, needs: m.way === "image_to_video" ? [`frame:${s.id}`] : looks(s), resolution: m.videoSize, seconds: s.seconds, aspect: settings.aspect });
  });
  const scenes = story.scenes.map((s) => `scene:${s.id}`);
  add({ part: "preview", stage: "scenes", label: "First pass", model: null, task: "preview", needs: scenes });
  const gate = settings.pause ? ["preview"] : [];
  story.scenes.forEach((s, i) => {
    for (const l of s.lines) add({ part: `line:${l.id}`, stage: "voices", label: `Scene ${i + 1} voice`, model: m.voices.find((v) => v.id === voiceOf(story, l)?.model) ?? m.speech, task: "speech", needs: gate, characters: l.text.length });
  });
  const ready: string[] = [];
  story.scenes.forEach((s, i) => {
    const seen = s.lines.filter((l) => l.speaker !== NARRATOR);
    add({ part: `shot:${s.id}`, stage: "sync", label: `Scene ${i + 1} timing`, model: null, task: "shot", needs: [`scene:${s.id}`, ...s.lines.map((l) => `line:${l.id}`)] });
    if (seen.length && m.lips) {
      add({ part: `lips:${s.id}`, stage: "sync", label: `Scene ${i + 1} lip sync`, model: m.lips, task: "lipsync", needs: [`shot:${s.id}`], seconds: s.seconds, optional: true });
      ready.push(`lips:${s.id}`);
    } else ready.push(`shot:${s.id}`);
    if (m.sound && s.sounds) {
      const lengths = m.sound.options.durations ?? [5];
      add({ part: `sound:${s.id}`, stage: "sounds", label: `Scene ${i + 1} sound`, model: m.sound, task: "sound_effect", needs: gate, seconds: lengths.find((d) => d >= s.seconds) ?? lengths.at(-1), optional: true });
      ready.push(`sound:${s.id}`);
    }
  });
  if (m.music && settings.music) {
    const total = story.scenes.reduce((n, s) => n + s.seconds, 0);
    const lengths = (m.music.options.durations ?? [60]).filter((d) => d <= 60);
    add({ part: "music", stage: "sounds", label: "Music", model: m.music, task: "music", needs: gate, seconds: lengths.find((d) => d >= total) ?? lengths.at(-1), optional: true });
    ready.push("music");
  }
  add({ part: "cut", stage: "cut", label: "Assembly", model: null, task: "cut", needs: ready });
  let last = "cut";
  const from = FRAME[settings.aspect][heightOf(m.videoSize ?? "720p")]?.[settings.aspect === "9:16" ? 0 : 1] ?? 480;
  const to = heightOf(settings.output);
  if (m.upscale && to > from * 1.05) {
    const total = story.scenes.reduce((n, s) => n + s.seconds, 0);
    // Large jumps are done in two passes.
    const factors = to / from > 4 ? [2, to / from / 2] : [to / from];
    factors.forEach((factor, i) => {
      const resolution = i === factors.length - 1 ? settings.output : "720p";
      add({ part: `upscale:${i + 1}`, stage: "upscale", label: factors.length > 1 ? `Upscale, pass ${i + 1}` : `Upscale to ${settings.output}`, model: m.upscale!, task: "upscale_video", needs: [last], resolution, seconds: total, factor });
      last = `upscale:${i + 1}`;
    });
  }
  add({ part: "final", stage: "final", label: "Finished film", model: null, task: "final", needs: [last] });
  return pieces;
}

/** Everything that has to be made again when some pieces change. */
export function downstream(pieces: Piece[], changed: string[]) {
  const stale = new Set(changed);
  for (const p of pieces) if (p.needs.some((n) => stale.has(n))) stale.add(p.part);
  return stale;
}

/** Which pieces an edited story makes out of date. */
export function changedParts(before: Story, after: Story): string[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const parts: string[] = [];
  const look = !same([before.look], [after.look]);
  for (const c of before.characters) {
    const now = after.characters.find((x) => x.id === c.id);
    if (!now || look || c.appearance !== now.appearance || c.lookId !== now.lookId) {
      parts.push(`character:${c.id}`);
      // A picture that was supplied has no piece of its own to depend on.
      for (const s of before.scenes) if (s.characters.includes(c.id)) parts.push(`frame:${s.id}`, `scene:${s.id}`);
    }
    if (!now || !same(c.voice, now.voice)) for (const s of before.scenes) for (const l of s.lines) if (l.speaker === c.id) parts.push(`line:${l.id}`);
  }
  if (!same(before.narrator, after.narrator)) for (const s of before.scenes) for (const l of s.lines) if (l.speaker === NARRATOR) parts.push(`line:${l.id}`);
  for (const p of before.places) if (look || !same(p, after.places.find((x) => x.id === p.id))) parts.push(`place:${p.id}`);
  for (const s of before.scenes) {
    const now = after.scenes.find((x) => x.id === s.id);
    const seen = ({ lines, sounds: _sounds, next: _next, title: _title, ...rest }: Scene) => [rest, speaker({ lines })];
    if (!now || look || !same(seen(s), seen(now))) parts.push(`frame:${s.id}`, `scene:${s.id}`);
    if (!now || s.sounds !== now.sounds) parts.push(`sound:${s.id}`);
    if (!now || !same(s.lines.map((l) => [l.id, l.pause]), now.lines.map((l) => [l.id, l.pause]))) parts.push(`shot:${s.id}`);
    for (const l of s.lines) {
      const line = now?.lines.find((x) => x.id === l.id);
      if (!line || line.text !== l.text || line.emotion !== l.emotion || line.speaker !== l.speaker) parts.push(`line:${l.id}`);
    }
  }
  if (before.music !== after.music) parts.push("music");
  if (!same(before.scenes.map((s) => [s.id, s.next]), after.scenes.map((s) => [s.id, s.next])) || before.title !== after.title) parts.push("preview", "cut");
  return parts;
}

// ─────────────────────────────── What is asked for ───────────────────────────────

/** Who is talking on screen in a shot. There is never more than one. */
export const speaker = (s: Pick<Scene, "lines">) => s.lines.find((l) => l.speaker !== NARRATOR)?.speaker;

export const characterPrompt = (story: Story, style: string, c: Story["characters"][number]) =>
  `Character reference of one original, fictional person: ${c.appearance}. ${c.personality ? `Personality: ${c.personality}.` : ""} Three-quarter portrait from the knees up, facing the camera, relaxed neutral expression, mouth closed, both hands visible, plain soft-grey studio backdrop, even light. ${FILM_STYLES[style]?.look ?? ""} No text, no logos.`;

export const placePrompt = (story: Story, style: string, p: Story["places"][number]) =>
  `Establishing view of a film location with no people: ${p.description}. ${story.look} ${FILM_STYLES[style]?.look ?? ""} No text, no logos.`;

/** One shot, described completely, because the video model knows nothing about the others. */
export function scenePrompt(story: Story, style: string, s: Scene, way: Methods["way"], still = false) {
  const people = s.characters.map((id) => story.characters.find((c) => c.id === id)!).filter(Boolean);
  const place = story.places.find((p) => p.id === s.place);
  const talking = people.find((p) => p.id === speaker(s));
  // Reference pictures are sent in this order: people first, then the place.
  const tag = (i: number) => (way === "reference_to_video" ? ` (@Image${i + 1})` : way === "image_to_video" && still ? ` (reference picture ${i + 1})` : "");
  const others = people.filter((p) => p !== talking).map((p) => p.name);
  return [
    s.shot && `${s.shot}.`,
    s.move && !still && `Camera: ${s.move}.`,
    people.length ? `${people.map((p, i) => `${p.name}${tag(i)}: ${p.appearance}`).join(" ")} They look exactly as in the references: same face, hair, clothes and build.` : "",
    place && `Setting${tag(people.length)}: ${place.description}.`,
    s.positions && `Positions: ${s.positions}.`,
    s.action,
    s.expressions && `Expressions: ${s.expressions}.`,
    talking && !still && `${talking.name} is the only one speaking: natural mouth movement, small head movements and gestures, looking at ${others[0] ?? "the person they're talking to"}.`,
    others.length && talking && `${others.join(" and ")} ${others.length > 1 ? "listen" : "listens"} with ${others.length > 1 ? "mouths" : "mouth"} closed and ${others.length > 1 ? "react" : "reacts"} with ${others.length > 1 ? "their" : "the"} eyes and face.`,
    !talking && people.length > 0 && !still && "Nobody speaks; mouths stay closed.",
    s.lighting && `Light: ${s.lighting}.`,
    story.look,
    FILM_STYLES[style]?.look,
    "Natural hands and body movement. No text, captions, logos or watermarks.",
  ].filter(Boolean).join(" ");
}

export const storyPrompt = (seconds: number, style: string, cast: string) => `You are a film writer. Turn the person's idea, story or script into a short film of about ${seconds} seconds. If they gave a finished script, keep their words and order and only organise it.

Reply with only a JSON object, no code fence:
{"title": string, "logline": string, "script": string, "look": string, "music": string, "characters": [{"name": string, "appearance": string, "personality": string, "category": string}], "narrator": {"category": string}, "places": [{"name": string, "description": string}]}

"script" is the full script with scene headings, action and dialogue: a strong opening moment, real conversation between people who react to each other, and an ending that lands. Spoken words total at most ${Math.round(seconds * 1.9)}. Narration only where a picture can't say it.
"appearance" pins one person down exactly, in 40 to 70 words: apparent age, build, skin, face shape, eyes, hair colour and cut, and one fixed outfit with colours and accessories. Every character must be original and fictional: never a real person, celebrity, brand or existing character.
"category" is the kind of voice: young, male, female, older, deep, high, cartoon, narrator, documentary, cinematic, comedic, robotic, fantasy, villain, friendly or emotional.
"look" is one or two sentences on the light, colour and lens feel of the whole film. Visual style: ${FILM_STYLES[style]?.look ?? "cinematic"}
"music" describes an original instrumental score: instruments, tempo and how it develops. Name no artists or songs.
Use 1 to 5 characters and 1 to 6 places. Keep anything involving children or teenagers wholesome and suitable for a family audience.${cast ? `\n\nThis is an episode in a series. Use this cast exactly as described and keep to the series notes:\n${cast}` : ""}`;

export const storyboardPrompt = (seconds: number, maxShot: number) => `You are a director planning every shot of a short film from its script. The film lasts about ${seconds} seconds.

Reply with only a JSON object, no code fence:
{"scenes": [{"title": string, "seconds": number, "characters": [string], "place": string, "positions": string, "shot": string, "move": string, "action": string, "expressions": string, "lighting": string, "sounds": string, "next": "cut" | "dissolve" | "black", "lines": [{"speaker": string, "text": string, "emotion": string, "pause": number}]}]}

Rules:
- About ${Math.max(2, Math.round(seconds / 6))} shots of 4 to ${maxShot} seconds. One continuous action per shot.
- Only one person speaks on screen in a shot. Cover conversations as shot and reverse shot, with close-ups for the important lines and a wide shot to set each place.
- Speech is about 2.6 words a second, and must fit inside its shot with room to breathe.
- Use every spoken line of the script, in order, word for word. "speaker" is a character's name, or "narrator".
- Characters look at each other, not the camera, and listeners react. Keep who stands on which side the same through a scene.
- "action" says what happens in 25 to 50 words, including body movement and hands. Vary angles and camera moves with a reason.
- "emotion" is one of: ${EMOTIONS.join(", ")}, or "". "pause" is the silence after the line, 0 to 1.5 seconds.
- "sounds" describes the shot's background and effects, such as "quiet kitchen, kettle starting to boil, chair scraping". Never speech or music.
- "next" is "cut" unless time passes or the place changes.`;

/** Pulls the JSON out of a reply, even if the model added a fence or a sentence around it. */
export function readJsonReply(text: string): unknown {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to < from) throw new Error("No JSON in the reply");
  return JSON.parse(text.slice(from, to + 1));
}

/** The assembled film as an editable timeline, with every voice, sound and the music on its own track. */
export function filmTimeline(
  story: Story, settings: FilmSettings, height: 480 | 720 | 1080,
  made: Record<string, { id: string; duration: number | null } | undefined>,
): Timeline {
  const shots = story.scenes.flatMap((s, i) => {
    const file = made[`lips:${s.id}`] ?? made[`shot:${s.id}`];
    if (!file) return [];
    const plan = layOut(s.lines.map((l) => ({ id: l.id, seconds: made[`line:${l.id}`]?.duration ?? 1, pause: l.pause })), s.seconds);
    const seconds = Math.min(plan.seconds, file.duration ?? plan.seconds);
    const clip: Clip = { id: file.id, kind: "video", title: s.title || `Scene ${i + 1}`, from: 0, to: seconds, volume: 1, fit: "cover", look: "", next: s.next };
    return [{ scene: s, plan, clip }];
  });
  const clips = shots.map((s) => s.clip);
  const at = starts(clips);
  const audio: Timeline["audio"] = [];
  const texts: Timeline["texts"] = [];
  shots.forEach(({ scene, plan, clip }, i) => {
    for (const l of plan.lines) {
      const line = scene.lines.find((x) => x.id === l.id)!;
      const voice = made[`line:${l.id}`];
      // On-screen dialogue is already part of the shot. Narration is laid over it.
      if (line.speaker === NARRATOR && voice) {
        audio.push({ id: voice.id, title: "Narrator", track: "voice", at: at[i] + l.at, from: 0, to: voice.duration ?? l.to - l.at, volume: 1, fade: 0, loop: false, tempo: plan.tempo });
      }
      if (settings.subtitles) texts.push(...captions(line.text, at[i] + l.at, at[i] + l.to).map((c) => ({ ...c, place: "bottom" as const, size: "medium" as const, color: "#ffffff", box: false, subtitle: true })));
    }
    const sound = made[`sound:${scene.id}`];
    if (sound) audio.push({ id: sound.id, title: scene.sounds.slice(0, 80), track: "sound", at: at[i], from: 0, to: Math.min(clip.to, sound.duration ?? clip.to), volume: 0.55, fade: 0.4, loop: false, tempo: 1 });
  });
  if (made.music) audio.push({ id: made.music.id, title: "Music", track: "music", at: 0, from: 0, to: totalSeconds(clips), volume: 0.32, fade: 2, loop: true, tempo: 1 });
  return { aspect: settings.aspect, height, fps: settings.fps === 60 ? 30 : settings.fps, clips, audio, texts, roomTone: true };
}
