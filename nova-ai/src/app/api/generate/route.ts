import { after } from "next/server";
import { z } from "zod";
import { heightOf } from "@/lib/film";
import { mediaReady, voicesFor } from "@/lib/media/registry";
import { bestResolution, creditCost, eligible, FEATURES, rankFor, resolutionName, TASK_FEATURE } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { measure, VOICE_EFFECTS } from "@/lib/server/ffmpeg";
import { ApiError, logError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { CREATIONS, dispatch, download, enqueue, getMediaModels, toMediaOption, type StoredRequest } from "@/lib/server/media";
import { locked, rankWith } from "@/lib/server/quality";
import { checkContent } from "@/lib/server/safety";
import { requireTool } from "@/lib/server/settings";
import { checkVoice, toChoice } from "@/lib/server/voices";
import type { Character, MediaTask } from "@/lib/types";
import { EMOTIONS, speechRequest, type VoiceChoice } from "@/lib/voices";

/** Some providers only answer once the work is done, so the background part of this can take minutes. */
export const maxDuration = 300;

const Input = z.object({
  /** A model id, or "auto" for the best one the plan has. */
  model: z.string().max(60),
  task: z.string().max(40),
  prompt: z.string().trim().max(10_000).default(""),
  count: z.number().int().min(1).max(4).default(1),
  aspect: z.string().max(10).optional(),
  resolution: z.string().max(10).optional(),
  duration: z.number().min(1).max(600).optional(),
  sound: z.boolean().optional(),
  voice: z.string().max(100).optional(),
  directions: z.string().max(1000).optional(),
  speed: z.number().min(0.7).max(1.2).optional(),
  emotion: z.enum(EMOTIONS).optional(),
  pitch: z.number().min(-8).max(8).optional(),
  effect: z.enum(VOICE_EFFECTS).optional(),
  voiceName: z.string().max(60).optional(),
  pronunciations: z.array(z.object({ from: z.string().trim().max(60), to: z.string().trim().max(60) })).max(40).optional(),
  /** A saved character to speak as. Replaces every other voice setting. */
  character: z.uuid().optional(),
  lyrics: z.string().max(5000).optional(),
  instrumental: z.boolean().optional(),
  /** Ids of the person's own creations or uploads. */
  inputs: z.array(z.object({ role: z.enum(["image", "end", "video", "audio"]), id: z.uuid() })).max(12).default([]),
  /** A black and white PNG the same size as the picture; white is what to change. */
  mask: z.base64().max(4_000_000).optional(),
  /** Extra details to keep with the result, such as the style that was picked. */
  note: z.record(z.string(), z.union([z.string().max(300), z.number(), z.boolean()])).optional(),
});

const NEEDS: Partial<Record<MediaTask, ("image" | "video" | "audio" | "mask" | "prompt")[]>> = {
  generate: ["prompt"], edit: ["image", "prompt"], erase: ["image", "mask"], erase_prompt: ["image", "prompt"], remove_background: ["image"],
  upscale: ["image"], enhance: ["image"], text_to_video: ["prompt"], image_to_video: ["image", "prompt"], reference_to_video: ["image", "prompt"],
  edit_video: ["video", "prompt"], lipsync: ["video", "audio"], motion: ["image", "video"], upscale_video: ["video"], remove_video_background: ["video"], speech: ["prompt"],
  transcribe: ["audio"], isolate: ["audio"], sound_effect: ["prompt"], music: ["prompt"],
};
const WORDS = { image: "Add a picture first.", video: "Add a video first.", audio: "Add a recording first.", mask: "Brush over what you want to remove first.", prompt: "Describe what you want first." };

export const POST = route("generate", async (request) => {
  const { user, profile } = await requireUser();
  const input = await readJson(request, Input);
  const task = input.task as MediaTask;
  const [models, plan] = await Promise.all([getMediaModels(), getPlan(profile)]);
  const options = models.map(toMediaOption);
  let choice = await speaking(input, user.id);
  const chosen = input.model === "auto" && !choice ? eligible(options, task, plan)[0]?.id : (choice?.model ?? input.model);
  const model = models.find((m) => m.id === chosen && m.enabled);
  const option = options.find((m) => m.id === chosen);
  const endpoint = model?.endpoints[task];
  const feature = TASK_FEATURE[task];
  if (feature && !plan.features.includes(feature)) throw locked(FEATURES[feature].label, await rankWith(feature), FEATURES[feature].gain);
  if (input.model === "auto" && !model) {
    const above = options.filter((m) => m.ready && m.tasks.includes(task)).sort((a, b) => a.rank - b.rank)[0];
    if (above) throw locked(above.name, above.rank, above.description);
    throw new ApiError(503, "This tool needs a provider key before it can be used.", "setup");
  }
  if (!model || !option || !endpoint) throw new ApiError(404, "That model isn't available. Pick another one.");
  const settings = await requireTool(model.kind);
  if (settings.maintenance_mode && profile.role !== "admin") throw new ApiError(503, "The site is under maintenance. Please try again soon.");
  if (!mediaReady(model.provider)) throw new ApiError(503, "This tool needs a provider key before it can be used.", "setup");
  await rateLimit(`generate:${user.id}`, 60, 60, "That's a lot at once. Wait a minute and try again.");

  const db = adminClient();
  if (settings.monthly_budget_usd !== null && Number(must(await db.rpc("month_spend"))) >= settings.monthly_budget_usd) {
    throw new ApiError(503, "This site has reached its budget for the month. Please try again next month.");
  }

  const has = { image: false, video: false, audio: false, mask: Boolean(input.mask), prompt: Boolean(input.prompt) };
  const inputs: StoredRequest["inputs"] = [];
  if (input.inputs.length) {
    const ids = input.inputs.map((i) => i.id);
    const files = must(
      await db.from("creations").select("id, storage_path, mime").eq("user_id", user.id).eq("status", "ready").not("storage_path", "is", null).in("id", ids),
    ) as { id: string; storage_path: string; mime: string }[];
    for (const { role, id } of input.inputs) {
      const file = files.find((f) => f.id === id);
      if (!file) throw new ApiError(404, "One of those files is no longer in your library.");
      const kind = role === "end" ? "image" : role;
      // Transcription and clean-up also take the sound out of a video.
      if (!file.mime.startsWith(`${kind}/`) && !(kind === "audio" && file.mime.startsWith("video/"))) throw new ApiError(415, WORDS[kind]);
      has[kind] = true;
      inputs.push({ role, path: file.storage_path, mime: file.mime });
    }
  }
  for (const need of NEEDS[task] ?? []) if (!has[need]) throw new ApiError(400, WORDS[need]);
  if (task === "speech" && input.prompt.length > 4000) throw new ApiError(400, "Voiceovers can be up to 4,000 characters. Split longer scripts into parts.");
  if (model.options.lyrics === "required" && !input.lyrics?.trim()) throw new ApiError(400, "This model sings your words. Write some lyrics first.");
  const { aspects, resolutions, durations } = model.options;
  if (input.model === "auto") {
    // The best size the plan has, and the closest shape and length the model makes.
    input.resolution ??= bestResolution(option, plan.rank);
    if (input.aspect && !aspects?.includes(input.aspect)) input.aspect = undefined;
    if (input.resolution && !resolutions?.includes(input.resolution)) input.resolution = bestResolution(option, plan.rank);
    if (input.duration && !durations?.includes(input.duration)) input.duration = durations?.filter((d) => rankFor(option, { duration: d }) <= plan.rank).sort((a, b) => Math.abs(a - input.duration!) - Math.abs(b - input.duration!))[0];
  }
  if (input.aspect && !aspects?.includes(input.aspect)) throw new ApiError(400, `${model.name} doesn't make that shape.`);
  if (input.resolution && !resolutions?.includes(input.resolution)) throw new ApiError(400, `${model.name} doesn't make that size.`);
  if (input.duration && !durations?.includes(input.duration)) throw new ApiError(400, `${model.name} doesn't make that length.`);
  // What will really be used when nothing was picked, so the price and the plan check are about the real thing.
  const resolution = input.resolution ?? resolutions?.[0];
  const duration = input.duration ?? durations?.[0];
  const needed = rankFor(option, { resolution, duration });
  if (needed > plan.rank) {
    const what = option.rank > plan.rank ? option.name : rankFor(option, { resolution }) > plan.rank ? `${resolutionName(resolution!)} in ${option.name}` : `${duration} seconds in ${option.name}`;
    throw locked(what, needed, option.rank > plan.rank ? option.description : "");
  }
  if (input.count > plan.max_batch) throw locked(`Making ${input.count} at once`, plan.rank + 1, "");
  if (input.emotion && !plan.features.includes("emotions")) throw locked(FEATURES.emotions.label, await rankWith("emotions"), FEATURES.emotions.gain);
  if (plan.storage_limit_mb !== null && plan.storage_used >= plan.storage_limit_mb * 1e6) {
    throw new ApiError(402, "Your storage is full. Delete some creations or choose a bigger plan.", "credits");
  }
  // Audio is charged by its real length, measured here.
  const spoken = option.unit === "minute" || task === "lipsync" || task === "upscale_video" || task === "motion" || task === "edit_video" || task === "remove_video_background";
  const measured = spoken ? (await measure(await download(inputs.find((i) => i.role === (task === "lipsync" ? "video" : has.video ? "video" : "audio"))!.path))) : null;
  const factor = task === "upscale_video" ? targetFactor(measured!, resolution!) : undefined;
  const characters = input.prompt.length;
  const credits = creditCost(option, { resolution, duration: measured ? undefined : duration, seconds: measured?.duration ?? undefined, characters });

  await checkContent(user.id, task === "speech" ? "spoken audio" : model.kind, [input.prompt, input.lyrics, input.directions, choice?.directions], { photo: has.image || has.video });

  try {
    if (input.mask) {
      const bytes = Buffer.from(input.mask, "base64");
      if (bytes[0] !== 0x89) throw new ApiError(400, "The brushed area couldn't be read. Try again.");
      const path = `${user.id}/masks/${crypto.randomUUID()}.png`;
      const { error } = await db.storage.from(CREATIONS).upload(path, new Blob([bytes], { type: "image/png" }));
      if (error) throw new Error(`Storage: ${error.message}`);
      inputs.push({ role: "mask", path, mime: "image/png" });
    }
    const { aspect, sound, lyrics, instrumental, prompt } = input;
    if (task === "speech" && !choice) {
      const live = input.voice ? [] : await voicesFor(model);
      choice = {
        model: model.id, voice: input.voice ?? live[0]?.id ?? "", voiceName: input.voiceName ?? "", directions: input.directions ?? "", emotion: input.emotion ?? "",
        speed: input.speed ?? 1, pitch: input.pitch ?? 0, effect: input.effect ?? "", pronunciations: input.pronunciations ?? [],
      };
      await checkVoice(model, choice.voice, user.id);
    }
    const speech = choice ? speechRequest(prompt, choice, option, input.emotion ?? choice.emotion) : {};
    const settings = { aspect, resolution, duration, sound, lyrics, instrumental };
    const stored: StoredRequest = { task, endpoint, prompt, ...settings, ...speech, factor, inputs };
    const title = (typeof input.note?.title === "string" ? input.note.title : prompt) || TITLES[task] || model.name;
    const rows = await enqueue(profile, plan, {
      model, task, request: stored, title, credits, count: input.count,
      params: {
        ...settings, ...(choice ? { voice: choice.voice, voiceName: choice.voiceName, directions: choice.directions, emotion: input.emotion ?? choice.emotion, speed: choice.speed, pitch: choice.pitch, effect: choice.effect } : {}),
        ...input.note, sources: input.inputs.map((i) => i.id),
      },
    });
    after(() => dispatch().catch((e) => logError("jobs", e, { userId: user.id })));
    return Response.json({ creations: rows, plan: await getPlan(profile) });
  } catch (error) {
    const masks = inputs.filter((i) => i.role === "mask").map((i) => i.path);
    if (masks.length) await db.storage.from(CREATIONS).remove(masks);
    throw error;
  }
});

/** A saved character's own voice, exactly as it was saved. */
async function speaking(input: z.infer<typeof Input>, userId: string): Promise<VoiceChoice | null> {
  if (!input.character) return null;
  const [c] = must(await adminClient().from("characters").select("*").eq("id", input.character).eq("user_id", userId)) as Character[];
  if (!c) throw new ApiError(404, "That character no longer exists.");
  return toChoice(c);
}

/** How much larger to make a video to reach a size. It never pretends to: the finished file is measured. */
function targetFactor(real: { width: number | null; height: number | null }, resolution: string) {
  const short = Math.min(real.width ?? 0, real.height ?? 0);
  if (!short) throw new ApiError(415, "That video couldn't be read.");
  const factor = heightOf(resolution) / short;
  if (factor <= 1.02) throw new ApiError(400, `This video is already ${resolution} or larger.`);
  return Math.min(4, Math.round(factor * 1000) / 1000);
}

const TITLES: Partial<Record<MediaTask, string>> = {
  erase: "Object removed", remove_background: "Background removed", upscale: "Upscaled", enhance: "Restored", motion: "Motion transfer",
  upscale_video: "Upscaled video", remove_video_background: "Video cutout", transcribe: "Transcript", isolate: "Clean voice",
};
