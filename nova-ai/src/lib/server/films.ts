import "server-only";
import { z } from "zod";
import { costOf, explainProviderError, streamModel } from "@/lib/ai";
import { emptyUsage } from "@/lib/ai/types";
import {
  changedParts, characterPrompt, chooseMethods, downstream, filmOutputs, filmPieces, FilmSettings, filmTimeline, heightOf, layOut, longestShot, NARRATOR, placePrompt,
  readJsonReply, scenePrompt, speaker, Story, storyboardPrompt, storyPrompt, tidyStory, voiceOf, type Methods, type Piece, type Scene,
} from "@/lib/film";
import { filmCredits, rankFor } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import { FRAME, qualityName } from "@/lib/timeline";
import type { Character, Creation, MediaModelOption, Profile, Series } from "@/lib/types";
import { speechRequest } from "@/lib/voices";
import { getPlan } from "./billing";
import { chooseModel, creditsForCost, holdReply, recordUsage, settleCredits, withinPlan } from "./chat";
import { joinSound, prepareShot, render } from "./ffmpeg";
import { ApiError, logError, must } from "./http";
import { advanceJob, CREATION_COLUMNS, download, enqueue, enqueueLocal, filesOf, getMediaModels, removeCreations, toMediaOption, type StoredRequest } from "./media";
import { locked } from "./quality";
import { SAFETY_PROMPT } from "@/lib/ai/rules";
import { checkContent } from "./safety";
import { getSettings, getUsableModels } from "./settings";
import { assignVoices, checkVoice, toChoice } from "./voices";

/** The film engine. A film is a list of pieces; every finished piece calls advanceFilm, which starts whatever that made possible. */

export interface FilmRow {
  id: string;
  user_id: string;
  series_id: string | null;
  title: string;
  idea: string;
  settings: FilmSettings;
  story: Story | null;
  status: "writing" | "review" | "making" | "paused" | "ready";
  stage: string;
  error: string | null;
  attempts: Record<string, number>;
  notes: string[];
  created_at: string;
  updated_at: string;
}
export const FILM_COLUMNS = "id, user_id, series_id, title, idea, settings, story, status, stage, error, attempts, notes, created_at, updated_at";
/** Each piece is tried this many times before the film stops and asks. */
const TRIES = 3;

const now = () => new Date().toISOString();

export async function getFilm(id: string, userId?: string): Promise<FilmRow> {
  let query = adminClient().from("films").select(FILM_COLUMNS).eq("id", id);
  if (userId) query = query.eq("user_id", userId);
  const [film] = must(await query) as unknown as FilmRow[];
  if (!film) throw new ApiError(404, "That film no longer exists.");
  return film;
}

async function update(id: string, patch: Partial<FilmRow> & { locked_until?: string | null }) {
  must(await adminClient().from("films").update({ ...patch, updated_at: now() }).eq("id", id).select("id"));
}

const partsOf = async (id: string) =>
  must(await adminClient().from("creations").select(`${CREATION_COLUMNS}, storage_path, model_id`).eq("film_id", id).not("part", "is", null).order("created_at")) as unknown as (Creation & {
    storage_path: string | null;
    model_id: string | null;
    part: string;
  })[];

export async function planFor(film: FilmRow, profile: Profile) {
  const [plan, models] = await Promise.all([getPlan(profile), getMediaModels()]);
  const options = models.map(toMediaOption);
  const { methods, missing } = chooseMethods(options, plan, film.settings);
  return { plan, models, options, methods, missing };
}

/** What a finished film would be and cost with this plan, for a length and settings, before anything is written. */
export async function filmOffer(profile: Profile, settings: FilmSettings) {
  const { plan, options, methods, missing } = await planFor({ settings } as FilmRow, profile);
  if (!methods) return { ready: false as const, missing };
  const shots = Math.max(2, Math.round(settings.seconds / 6));
  // A typical story of this length: three people, two places, and someone speaking in most shots.
  const example = Story.parse({
    title: "Example", characters: ["a", "b", "c"].map((id) => ({ id, name: id, appearance: "x" })), places: ["p", "q"].map((id) => ({ id, name: id, description: "x" })),
    scenes: Array.from({ length: shots }, (_, i) => ({
      id: `s${i}`, seconds: Math.max(3, Math.min(15, settings.seconds / shots)), characters: [["a", "b", "c"][i % 3]], place: ["p", "q"][i % 2], sounds: "x",
      lines: i % 5 ? [{ id: `l${i}`, speaker: i % 4 ? ["a", "b", "c"][i % 3] : NARRATOR, text: "Words that take a few seconds to say out loud." }] : [],
    })),
  });
  const pieces = filmPieces(example, settings, methods);
  return {
    ready: true as const,
    credits: pieces.reduce((n, p) => n + p.credits, 0) + 4,
    outputs: filmOutputs(methods, plan.rank),
    locked: [...sizeRanks(options)].map(([size, rank]) => ({ size, rank })).filter((o) => o.rank > plan.rank),
    ...describe(methods),
  };
}

/** Which providers a film will use, in plain words. */
export const describe = (m: Methods) => ({
  firstPass: m.videoSize ?? "720p",
  uses: {
    Characters: m.way === "text_to_video" ? null : m.image.name, Scenes: m.video.name, Voices: m.speech.name, "Lip sync": m.lips?.name ?? null, "Sound effects": m.sound?.name ?? null,
    Music: m.music?.name ?? null, Upscaling: m.upscale?.name ?? null,
  } as Record<string, string | null>,
  /** How alike characters will look from scene to scene. */
  consistency: { reference_to_video: "reference", image_to_video: "frames", text_to_video: "words" }[m.way] as "reference" | "frames" | "words",
});

/** Which plan each finished size starts at, going by what is connected. */
function sizeRanks(options: MediaModelOption[]) {
  const ranks = new Map<string, number>();
  for (const m of options) if (m.ready && m.tasks.includes("upscale_video")) for (const size of m.options.resolutions ?? []) ranks.set(size, Math.min(ranks.get(size) ?? 9, rankFor(m, { resolution: size })));
  return ranks;
}

function checkOutput(size: string, methods: Methods, rank: number, options: MediaModelOption[]) {
  if (filmOutputs(methods, rank).includes(size)) return;
  const needed = sizeRanks(options).get(size);
  if (needed !== undefined && needed > rank) throw locked(`Finishing in ${size}`, needed, "");
  throw new ApiError(400, `Films can't be finished in ${size} with the providers that are connected.`);
}

export async function createFilm(profile: Profile, input: { idea: string; settings: FilmSettings; seriesId?: string | null }): Promise<FilmRow> {
  const { plan, options, methods, missing } = await planFor({ settings: input.settings } as FilmRow, profile);
  if (!methods) throw new ApiError(503, `Films need ${missing.join(" and ")} to be connected first.`, "setup");
  checkOutput(input.settings.output, methods, plan.rank, options);
  if (input.seriesId) must(await adminClient().from("series").select("id").eq("id", input.seriesId).eq("user_id", profile.id).single());
  const [film] = must(
    await adminClient()
      .from("films")
      .insert({ user_id: profile.id, idea: input.idea, settings: input.settings, series_id: input.seriesId ?? null, title: input.idea.replace(/\s+/g, " ").slice(0, 80) })
      .select(FILM_COLUMNS),
  ) as unknown as FilmRow[];
  return film;
}

// ───────────────────────────────── Writing ─────────────────────────────────

async function ask(profile: Profile, system: string, prompt: string, check: (reply: unknown) => unknown) {
  const [settings, models, plan] = await Promise.all([getSettings(), getUsableModels(), getPlan(profile)]);
  if (!models.length) throw new ApiError(503, "Films need a chat model to write the story. The administrator can add one.", "setup");
  const chosen = chooseModel(models, plan.rank, null, profile.default_model_id, settings.default_model_id);
  const hold = await holdReply(profile, "storyboard");
  const model = withinPlan(chosen, hold.plan);
  const startedAt = Date.now();
  let usage = emptyUsage();
  let cost = 0;
  let tokens = 0;
  let status: "complete" | "error" = "error";
  try {
    let problem = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      let text = "";
      let refused = false;
      for await (const event of streamModel({
        model, systemStable: `${system}\n\n${SAFETY_PROMPT}`, systemDynamic: "", turns: [{ role: "user", text: attempt ? `${prompt}\n\nYour last reply couldn't be used (${problem}). Reply with the complete JSON object only.` : prompt, files: [] }],
        effort: "medium", webSearch: false, tools: [], runTool: async () => ({ content: "", isError: true }), maxOutputTokens: Math.min(32_000, model.max_output_tokens), signal: AbortSignal.timeout(240_000),
      })) {
        if (event.type === "text") text += event.text;
        else if (event.type === "usage") usage = event.usage;
        else if (event.type === "finish") refused = event.reason === "refusal";
      }
      cost += costOf(model, usage);
      tokens += usage.outputTokens;
      if (refused) throw new ApiError(422, "The model declined to write this story. Changing the idea may help.");
      try {
        const reply = check(readJsonReply(text));
        status = "complete";
        return reply;
      } catch (error) {
        problem = error instanceof z.ZodError ? `${error.issues[0].path.join(".")}: ${error.issues[0].message}` : "it wasn't valid JSON";
      }
    }
    throw new ApiError(502, "The story came back in a form that couldn't be used. Try again.");
  } catch (error) {
    if (error instanceof ApiError) throw error;
    await logError("films:write", error, { userId: profile.id, detail: { model: model.model_id } });
    throw new ApiError(502, explainProviderError(error));
  } finally {
    await recordUsage({ userId: profile.id, model, kind: "storyboard", usage: { ...usage, outputTokens: tokens }, cost, status, latencyMs: Date.now() - startedAt });
    await settleCredits(hold.id, status === "complete" ? creditsForCost(cost, tokens, settings) : 0, profile.id);
  }
}

const Draft = z.object({ title: z.string().min(1), script: z.string().min(1), characters: z.array(z.object({ name: z.string(), appearance: z.string() }).loose()).max(12), places: z.array(z.looseObject({ name: z.string(), description: z.string() })).min(1) }).loose();
const Board = z.object({ scenes: z.array(z.looseObject({ action: z.string() })).min(1) }).loose();

/** Steps one and two: the story, then every shot of it. */
export async function writeFilm(id: string) {
  const film = await getFilm(id);
  if (film.status !== "writing") return;
  const db = adminClient();
  // Only one process writes a film. The lock outlasts the longest answer.
  const { data: mine } = await db.from("films").update({ locked_until: new Date(Date.now() + 600_000).toISOString(), error: null }).eq("id", id).eq("status", "writing").or(`locked_until.is.null,locked_until.lt.${now()}`).select("id").maybeSingle();
  if (!mine) return;
  try {
    const profile = await profileOf(film.user_id);
    const { plan, options, methods, missing } = await planFor(film, profile);
    if (!methods) throw new ApiError(503, `Films need ${missing.join(" and ")} to be connected first.`);
    const cast = film.series_id ? (must(await db.from("characters").select("*").eq("series_id", film.series_id).eq("user_id", film.user_id)) as Character[]) : [];
    const [series] = film.series_id ? (must(await db.from("series").select("id, name, notes").eq("id", film.series_id)) as Series[]) : [];
    const { seconds, style } = film.settings;
    const known = series ? `<series name=${JSON.stringify(series.name)}>\n${series.notes}\n${cast.map((c) => `${c.narrator ? "Narrator" : c.name}: ${c.appearance || "appearance not fixed yet"}. ${c.directions}`).join("\n")}\n</series>` : "";
    const draft = (await ask(profile, storyPrompt(seconds, style, known), film.idea, (r) => Draft.parse(r))) as z.infer<typeof Draft>;
    await update(id, { stage: "storyboard", title: draft.title.slice(0, 120) });
    const maxShot = longestShot(methods.video, plan.rank);
    const people = draft.characters.map((c) => `${c.name}: ${c.appearance}`).join("\n");
    const board = (await ask(
      profile, storyboardPrompt(seconds, maxShot),
      `<script>\n${draft.script}\n</script>\n<characters>\n${people}\n</characters>\n<places>\n${draft.places.map((p) => `${p.name}: ${p.description}`).join("\n")}\n</places>\n<look>${String(draft.look ?? "")}</look>`,
      (r) => Board.parse(r),
    )) as z.infer<typeof Board>;
    const story = tidyStory({ ...draft, scenes: board.scenes }, seconds, maxShot);

    // Returning characters keep their saved voice and face. Everyone else gets their own voice from the library.
    for (const c of story.characters) {
      const saved = cast.find((x) => !x.narrator && x.name.toLowerCase() === c.name.toLowerCase());
      if (!saved) continue;
      Object.assign(c, { savedId: saved.id, voice: toChoice(saved), ...(saved.appearance ? { appearance: saved.appearance } : {}), ...(saved.look_id ? { lookId: saved.look_id } : {}) });
    }
    const teller = cast.find((c) => c.narrator);
    if (teller) Object.assign(story.narrator, { savedId: teller.id, voice: toChoice(teller) });
    const voices = await assignVoices(
      [...story.characters.filter((c) => !c.voice).map((c) => ({ key: c.id, category: c.category })), ...(story.narrator.voice ? [] : [{ key: NARRATOR, category: story.narrator.category }])], options, plan,
    );
    for (const c of story.characters) c.voice ??= voices[c.id];
    story.narrator.voice ??= voices[NARRATOR];
    await update(id, { story, title: story.title, status: "review", stage: "storyboard", locked_until: null });
  } catch (error) {
    if (!(error instanceof ApiError)) await logError("films", error, { userId: film.user_id });
    await update(id, { status: "paused", error: error instanceof ApiError ? error.message : "The story couldn't be written. Try again.", locked_until: null });
  }
}

export async function profileOf(userId: string): Promise<Profile> {
  const [profile] = must(await adminClient().from("profiles").select("*").eq("id", userId)) as Profile[];
  if (!profile) throw new ApiError(404, "That account no longer exists.");
  return profile;
}

/** The exact pieces and price of a written film. */
export async function filmPlan(film: FilmRow, profile: Profile) {
  const { plan, models, options, methods, missing } = await planFor(film, profile);
  if (!methods || !film.story) return { plan, models, options, methods, missing, pieces: [] as Piece[] };
  return { plan, models, options, methods, missing, pieces: filmPieces(film.story, film.settings, methods) };
}

/** Everything in a film that a provider will be asked to make. People can edit it, so it's checked as it stands before filming. */
export async function checkFilm(film: FilmRow, story: Story) {
  await checkContent(film.user_id, "a film", [
    story.title, story.look, story.music, ...story.characters.map((c) => `${c.name}: ${c.appearance}. ${c.personality}. ${c.voice?.directions ?? ""}`), story.narrator.voice?.directions, ...story.places.map((p) => `${p.name}: ${p.description}`),
    ...story.scenes.map((s) => [s.title, s.positions, s.shot, s.move, s.action, s.expressions, s.lighting, s.sounds, ...s.lines.map((l) => l.text)].join(". ")),
  ], { photo: story.characters.some((c) => c.lookId) });
}

/** Pictures someone supplied for a character must be their own. */
export async function checkStory(film: FilmRow, story: Story) {
  const looks = story.characters.flatMap((c) => (c.lookId ? [c.lookId] : []));
  if (looks.length) {
    const own = must(await adminClient().from("creations").select("id").eq("user_id", film.user_id).eq("kind", "image").eq("status", "ready").in("id", looks));
    if (own.length < new Set(looks).size) throw new ApiError(404, "One of those pictures is no longer in your library.");
  }
  const people = new Set([NARRATOR, ...story.characters.map((c) => c.id)]);
  const ids = new Set<string>();
  for (const s of story.scenes) {
    if (s.characters.some((c) => !people.has(c)) || (s.place && !story.places.some((p) => p.id === s.place))) throw new ApiError(400, `${s.title || "A scene"} uses someone or somewhere that isn't in the film.`);
    if (s.lines.some((l) => !people.has(l.speaker))) throw new ApiError(400, "A line has no speaker.");
    if (new Set(s.lines.map((l) => l.speaker).filter((x) => x !== NARRATOR)).size > 1) throw new ApiError(400, `Only one person can speak on screen in ${s.title || "a scene"}. Give the other person their own scene.`);
    for (const id of [s.id, ...s.lines.map((l) => l.id)]) {
      if (ids.has(id)) throw new ApiError(400, "Two scenes or lines share an id.");
      ids.add(id);
    }
  }
}

/** Throws away pieces that no longer match the story, so they're made again. Work that still fits is kept. */
export async function discard(film: FilmRow, parts: Iterable<string>) {
  const wanted = new Set(parts);
  const rows = (await partsOf(film.id)).filter((p) => wanted.has(p.part));
  await removeCreations(rows.map((r) => r.id));
}

export async function saveStory(film: FilmRow, profile: Profile, story: Story, settings: FilmSettings) {
  await checkStory(film, story);
  const before = await filmPlan(film, profile);
  const next = { ...film, story, settings };
  const stale = film.story ? downstream(before.pieces, changedParts(film.story, story)) : new Set<string>();
  const s = film.settings;
  if (s.aspect !== settings.aspect || s.style !== settings.style || s.videoModel !== settings.videoModel) for (const p of before.pieces) if (!p.part.startsWith("line:") && !p.part.startsWith("sound:") && p.part !== "music") stale.add(p.part);
  if (s.fps !== settings.fps) for (const p of downstream(before.pieces, before.pieces.filter((x) => x.task === "shot").map((x) => x.part))) stale.add(p);
  if (s.subtitles !== settings.subtitles || s.music !== settings.music || s.sounds !== settings.sounds) for (const p of downstream(before.pieces, ["cut"])) stale.add(p);
  if (s.output !== settings.output) for (const p of before.pieces) if (p.stage === "upscale" || p.stage === "final") stale.add(p.part);
  await discard(film, stale);
  const status = film.status === "writing" ? "review" : film.status === "review" ? "review" : stale.size || film.status !== "ready" ? "paused" : "ready";
  await update(film.id, { story, settings, title: story.title, status, error: null });
  return { ...next, status } as FilmRow;
}

// ───────────────────────────────── Making ─────────────────────────────────

/** Starts a film, or carries on after a stop. Checks the money, the voices and the size first, so nothing is a surprise halfway. */
export async function startFilm(film: FilmRow, profile: Profile) {
  const { plan, models, options, methods, missing, pieces } = await filmPlan(film, profile);
  if (!film.story) throw new ApiError(409, "This film hasn't been written yet.");
  if (!methods) throw new ApiError(503, `Films need ${missing.join(" and ")} to be connected first.`, "setup");
  checkOutput(film.settings.output, methods, plan.rank, options);
  const checked = new Set<string>();
  for (const line of film.story.scenes.flatMap((s) => s.lines)) {
    const voice = voiceOf(film.story, line);
    const who = line.speaker === NARRATOR ? "The narrator" : (film.story.characters.find((c) => c.id === line.speaker)?.name ?? "Someone");
    if (!voice?.voice) throw new ApiError(400, `${who} needs a voice first.`);
    const id = `${voice.model}/${voice.voice}`;
    if (checked.has(id)) continue;
    checked.add(id);
    if (!methods.voices.some((v) => v.id === voice.model)) throw new ApiError(402, `${who}'s voice isn't available on ${plan.plan_name}. Pick another voice for them.`, "upgrade");
    await checkVoice(models.find((m) => m.id === voice.model)!, voice.voice, film.user_id);
  }
  const rows = await partsOf(film.id);
  const have = new Set(rows.filter((r) => r.status !== "failed").map((r) => r.part));
  const need = pieces.filter((p) => !have.has(p.part)).reduce((n, p) => n + p.credits, 0);
  if (need > filmCredits(plan)) {
    throw new ApiError(402, `This film needs about ${need} credits and you have ${filmCredits(plan)}. Make it shorter, or choose a bigger plan.`, "credits");
  }
  // Earlier failures are forgiven, so every piece gets a fresh set of tries.
  const attempts: Record<string, number> = { ...film.attempts };
  for (const r of rows) if (r.status === "failed") attempts[r.part] = rows.filter((x) => x.part === r.part && x.status === "failed").length;
  if (film.settings.pause && rows.some((r) => r.part === "preview" && r.status === "ready")) attempts.approved = 1;
  await update(film.id, { status: "making", error: null, attempts });
}

/** Finishes a film in another size, keeping every scene, voice and sound. Checks everything before the old version goes. */
export async function upscaleFilm(film: FilmRow, profile: Profile, output: FilmSettings["output"]) {
  if (film.status !== "ready" || !film.story) throw new ApiError(409, "Finish the film first.");
  const settings = { ...film.settings, output };
  const { plan, options, methods, missing, pieces } = await filmPlan({ ...film, settings }, profile);
  if (!methods) throw new ApiError(503, `Films need ${missing.join(" and ")} to be connected first.`, "setup");
  checkOutput(output, methods, plan.rank, options);
  const need = pieces.filter((p) => p.stage === "upscale").reduce((n, p) => n + p.credits, 0);
  if (need > filmCredits(plan)) throw new ApiError(402, `Upscaling this film needs about ${need} credits and you have ${filmCredits(plan)}.`, "credits");
  await startFilm(await saveStory(film, profile, film.story, settings), profile);
}

/** Makes one piece again, and whatever was built from it. */
export async function redoPart(film: FilmRow, profile: Profile, part: string) {
  const { pieces } = await filmPlan(film, profile);
  if (!pieces.some((p) => p.part === part && p.credits > 0)) throw new ApiError(404, "That part isn't in the film any more.");
  await discard(film, downstream(pieces, [part]));
  await startFilm(await getFilm(film.id), profile);
}

/** Starts every piece whose ingredients are ready. Safe to call at any time, from anywhere, as often as you like. */
export async function advanceFilm(id: string): Promise<void> {
  const db = adminClient();
  const { data: got } = await db.from("films").update({ locked_until: new Date(Date.now() + 60_000).toISOString() }).eq("id", id).eq("status", "making").or(`locked_until.is.null,locked_until.lt.${now()}`).select(FILM_COLUMNS).maybeSingle();
  if (!got) {
    // Someone else is on it. Leave word that there's something new to look at.
    await db.from("films").update({ updated_at: new Date(0).toISOString() }).eq("id", id).eq("status", "making");
    return;
  }
  const film = got as unknown as FilmRow;
  let started = false;
  let again = false;
  try {
    const profile = await profileOf(film.user_id);
    const { plan, models, methods, missing, pieces } = await filmPlan(film, profile);
    if (!methods) return void (await update(id, { status: "paused", error: `Films need ${missing.join(" and ")} to be connected.` }));
    const rows = await partsOf(id);
    const live = new Map(rows.filter((r) => r.status !== "failed").map((r) => [r.part, r]));
    const failed = new Map<string, (typeof rows)[number][]>();
    for (const r of rows) if (r.status === "failed") failed.set(r.part, [...(failed.get(r.part) ?? []), r]);
    const attempts = film.attempts ?? {};
    const spent = (part: string) => (failed.get(part)?.length ?? 0) >= TRIES + (attempts[part] ?? 0);
    const without = new Set(pieces.filter((p) => p.optional && spent(p.part) && !live.has(p.part)).map((p) => p.part));
    const done = (part: string) => live.get(part)?.status === "ready" || without.has(part);

    const stuck = pieces.find((p) => !p.optional && spent(p.part) && !live.has(p.part));
    const open = pieces.filter((p) => !done(p.part));
    const stage = open[0]?.stage ?? "final";
    const notes = pieces.filter((p) => without.has(p.part)).map((p) => (p.stage === "sync" ? `${p.label} couldn't be done, so that shot plays without it.` : `${p.label} couldn't be made, so it was left out.`));
    if (!open.length) return void (await update(id, { status: "ready", stage: "final", error: null, notes }));
    if (stuck) {
      const why = failed.get(stuck.part)?.at(-1)?.error ?? "";
      return void (await update(id, { status: "paused", stage: stuck.stage, error: `${stuck.label} failed ${TRIES} times. ${why}`, notes }));
    }
    if (film.settings.pause && done("preview") && !rows.some((r) => r.part.startsWith("line:")) && !attempts.approved) {
      return void (await update(id, { status: "paused", stage: "voices", error: null, notes }));
    }

    const startable = open.filter((p) => !live.has(p.part) && p.needs.every(done));
    const files = Object.fromEntries([...live].filter(([, r]) => r.status === "ready").map(([k, r]) => [k, r]));
    for (const piece of startable) {
      const request = piece.model ? pieceRequest(film, piece, methods, files, await suppliedLooks(film)) : null;
      try {
        if (request) {
          await enqueue(profile, plan, {
            model: models.find((m) => m.id === piece.model!.id)!, task: request.stored.task, request: { ...request.stored, endpoint: models.find((m) => m.id === piece.model!.id)!.endpoints[request.stored.task]! },
            title: `${film.title}: ${piece.label}`, params: { resolution: piece.resolution, duration: piece.seconds, ...request.params }, credits: piece.credits, filmId: id, part: piece.part,
          });
        } else {
          await enqueueLocal(profile, plan, {
            local: { do: "film", step: piece.task as "shot" }, kind: "video", tool: piece.task === "final" ? "film" : "assemble", title: piece.task === "final" ? film.title : `${film.title}: ${piece.label}`, filmId: id, part: piece.part,
          });
        }
        started = true;
      } catch (error) {
        // The unique index means this piece has already been started elsewhere.
        if (error instanceof Error && /duplicate key/.test(error.message)) continue;
        if (error instanceof ApiError) return void (await update(id, { status: "paused", stage, error: error.message, notes }));
        throw error;
      }
    }
    // Whatever arrived while this was working left the time at zero.
    const { data: after } = await db.from("films").select("updated_at").eq("id", id).maybeSingle();
    again = Boolean(after && Date.parse(after.updated_at) === 0);
    await update(id, { stage, notes, error: null });
  } catch (error) {
    await logError("films", error, { userId: film.user_id, detail: { film: id } });
    await update(id, { status: "paused", error: "Something went wrong while making this film. Try again." });
  } finally {
    await db.from("films").update({ locked_until: null }).eq("id", id);
  }
  if (started) {
    const { dispatch } = await import("./media");
    await dispatch();
  }
  if (again) await advanceFilm(id);
}

async function suppliedLooks(film: FilmRow): Promise<Record<string, { storage_path: string; mime: string }>> {
  const ids = film.story!.characters.flatMap((c) => (c.lookId ? [c.lookId] : []));
  if (!ids.length) return {};
  const rows = must(await adminClient().from("creations").select("id, storage_path, mime").eq("user_id", film.user_id).eq("status", "ready").in("id", ids)) as { id: string; storage_path: string; mime: string }[];
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}

type Made = Record<string, Awaited<ReturnType<typeof partsOf>>[number] | undefined>;

/** Everything a provider needs to make one piece. */
function pieceRequest(film: FilmRow, piece: Piece, methods: Methods, made: Made, looks: Record<string, { storage_path: string; mime: string }>) {
  const story = film.story!;
  const { style } = film.settings;
  const [kind, id] = piece.part.split(":");
  const model = piece.model!;
  const base = { task: piece.task as StoredRequest["task"], endpoint: "", aspect: piece.aspect, resolution: piece.resolution, duration: piece.seconds, inputs: [] as StoredRequest["inputs"] };
  const file = (part: string, role: StoredRequest["inputs"][number]["role"]) => ({ role, path: made[part]!.storage_path!, mime: made[part]!.mime! });
  const scene = story.scenes.find((s) => s.id === id);
  const pictures = (s: Scene) => [
    ...s.characters.flatMap((c) => {
      const own = looks[story.characters.find((x) => x.id === c)?.lookId ?? ""];
      return own ? [{ role: "image" as const, path: own.storage_path, mime: own.mime }] : made[`character:${c}`] ? [file(`character:${c}`, "image")] : [];
    }),
    ...(s.place && made[`place:${s.place}`] ? [file(`place:${s.place}`, "image")] : []),
  ];
  const make = (stored: Partial<StoredRequest> & { prompt: string }, params: Record<string, unknown> = {}) => ({ stored: { ...base, ...stored } as StoredRequest, params });
  switch (kind) {
    case "character":
      return make({ prompt: characterPrompt(story, style, story.characters.find((c) => c.id === id)!) });
    case "place":
      return make({ prompt: placePrompt(story, style, story.places.find((p) => p.id === id)!) });
    case "frame":
      return make({ prompt: `The first frame of a film shot. ${scenePrompt(story, style, scene!, "image_to_video", true)}`, inputs: pictures(scene!) });
    case "scene": {
      const most = model.options.max_images ?? 4;
      const inputs = methods.way === "reference_to_video" ? pictures(scene!).slice(0, most) : methods.way === "image_to_video" ? [file(`frame:${id}`, "image")] : [];
      // Sound is made separately, so voices stay the same in every scene.
      return make({ prompt: scenePrompt(story, style, scene!, methods.way), sound: false, inputs });
    }
    case "line": {
      const s = story.scenes.find((x) => x.lines.some((l) => l.id === id))!;
      const line = s.lines.find((l) => l.id === id)!;
      const voice = voiceOf(story, line)!;
      const { prompt, ...speech } = speechRequest(line.text, voice, model, line.emotion || voice.emotion);
      return make({ prompt, ...speech, aspect: undefined, resolution: undefined, duration: undefined }, { voice: voice.voice, voiceName: voice.voiceName, pitch: voice.pitch, effect: voice.effect, speed: voice.speed });
    }
    case "lips":
      // The recording is taken out of the prepared shot, so both are exactly the same length.
      return make({ prompt: "", inputs: [file(`shot:${id}`, "video"), file(`shot:${id}`, "audio")], group: scene!.characters.length > 1 });
    case "sound":
      return make({ prompt: `${scene!.sounds}. Natural location sound, no speech, no music.` });
    case "music":
      return make({ prompt: `${story.music || "Gentle cinematic underscore"}. Instrumental film score that sits quietly under dialogue.`, instrumental: true });
    case "upscale":
      return make({ prompt: "", factor: piece.factor, fps: film.settings.fps === 60 && piece.resolution === film.settings.output ? 60 : undefined, inputs: [file(id === "1" ? "cut" : "upscale:1", "video")] });
    default:
      throw new Error(`Unknown piece ${piece.part}`);
  }
}

/** The steps done here, with ffmpeg. */
export async function runFilmStep(filmId: string, part: string, step: "shot" | "preview" | "cut" | "final"): Promise<Uint8Array> {
  const film = await getFilm(filmId);
  const story = film.story!;
  const rows = (await partsOf(filmId)).filter((r) => r.status === "ready");
  const made: Made = Object.fromEntries(rows.map((r) => [r.part, r]));
  const profile = await profileOf(film.user_id);
  const { methods } = await planFor(film, profile);
  const first = made[`scene:${story.scenes[0].id}`];
  // Work at the size the scenes really came back in, not the size that was asked for.
  const height = (first ? Number((qualityName(first.width!, first.height!).match(/^(480|720|1080)p$/) ?? [])[1]) : 0) || Math.min(1080, heightOf(methods?.videoSize ?? "720p"));
  const size = FRAME[film.settings.aspect][height];
  const fps = film.settings.fps === 60 ? 30 : film.settings.fps;

  if (step === "shot") {
    const scene = story.scenes.find((s) => `shot:${s.id}` === part)!;
    const lines = scene.lines.map((l) => ({ ...l, file: made[`line:${l.id}`]! }));
    const plan = layOut(lines.map((l) => ({ id: l.id, seconds: l.file.duration ?? 1, pause: l.pause })), scene.seconds);
    const talker = speaker(scene);
    const spoken = await Promise.all(
      lines.filter((l) => l.speaker === talker).map(async (l) => ({ bytes: await download(l.file.storage_path!), at: plan.lines.find((x) => x.id === l.id)!.at, tempo: plan.tempo })),
    );
    return prepareShot(await download(made[`scene:${scene.id}`]!.storage_path!), spoken, { size, fps, seconds: plan.seconds });
  }
  if (step === "preview") {
    const clips = story.scenes.map((s) => ({ id: made[`scene:${s.id}`]!.id, kind: "video" as const, title: s.title, from: 0, to: made[`scene:${s.id}`]!.duration ?? s.seconds, volume: 0, fit: "cover" as const, look: "" as const, next: s.next }));
    return render({ aspect: film.settings.aspect, height: height as 480, fps, clips, audio: [], texts: [], roomTone: false }, await filesOf(film.user_id, clips.map((c) => c.id)));
  }
  if (step === "cut") {
    const timeline = filmTimeline(story, film.settings, height as 480, made);
    return render(timeline, await filesOf(film.user_id, [...timeline.clips, ...timeline.audio].map((x) => x.id)));
  }
  const picture = made["upscale:2"] ?? made["upscale:1"];
  const cut = await download(made.cut!.storage_path!);
  // The mastered sound goes back onto the upscaled picture untouched.
  return picture ? joinSound(await download(picture.storage_path!), cut) : cut;
}

/** Moves a watched film along: asks the providers about running pieces, then starts what's next. */
export async function nudgeFilm(id: string) {
  const running = must(await adminClient().from("creations").select("id").eq("film_id", id).eq("status", "running")) as { id: string }[];
  await Promise.all(running.map((r) => advanceJob(r.id).catch((e) => logError("jobs", e))));
  await advanceFilm(id);
}

export async function sweepFilms() {
  const db = adminClient();
  const films = must(await db.from("films").select("id, status").in("status", ["writing", "making"]).lt("updated_at", new Date(Date.now() - 20_000).toISOString()).order("updated_at").limit(20)) as { id: string; status: string }[];
  await Promise.all(films.map((f) => (f.status === "writing" ? writeFilm(f.id) : advanceFilm(f.id)).catch((e) => logError("films", e))));
  return films.length;
}

/** Everything the film page shows. */
export async function filmView(film: FilmRow, profile: Profile) {
  const [{ methods, missing, pieces, plan }, rows] = await Promise.all([filmPlan(film, profile), partsOf(film.id)]);
  const ready = new Set(rows.filter((r) => r.status !== "failed").map((r) => r.part));
  const { user_id: _, attempts: __, ...shown } = film;
  return {
    film: { ...shown, approved: Boolean(film.attempts?.approved) },
    parts: rows.map(({ storage_path: _path, model_id: _model, ...r }) => r),
    pieces: pieces.map((p) => ({ part: p.part, stage: p.stage, label: p.label, needs: p.needs, credits: p.credits })),
    credits: { total: pieces.reduce((n, p) => n + p.credits, 0), left: pieces.filter((p) => !ready.has(p.part)).reduce((n, p) => n + p.credits, 0) },
    outputs: methods ? filmOutputs(methods, plan.rank) : [],
    about: methods ? describe(methods) : null,
    missing,
    plan,
  };
}
export type FilmView = Awaited<ReturnType<typeof filmView>>;
