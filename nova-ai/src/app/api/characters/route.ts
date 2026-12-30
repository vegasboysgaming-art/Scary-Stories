import { z } from "zod";
import { mediaReady } from "@/lib/media/registry";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { VOICE_EFFECTS } from "@/lib/server/ffmpeg";
import { ApiError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { getMediaModels } from "@/lib/server/media";
import { locked, rankWith } from "@/lib/server/quality";
import { checkVoice } from "@/lib/server/voices";
import { FEATURES } from "@/lib/plans";
import { EMOTIONS } from "@/lib/voices";

/** Everything someone has saved for their stories: series, characters and voices they designed. */
export const GET = route("characters", async () => {
  const { supabase, user } = await requireUser();
  const [series, characters, designed] = await Promise.all([
    supabase.from("series").select("id, name, notes").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("characters").select("*").eq("user_id", user.id).order("created_at"),
    supabase.from("designed_voices").select("id, model_id, voice, name, description").eq("user_id", user.id).order("created_at", { ascending: false }),
  ]);
  return Response.json({ series: must(series), characters: must(characters), designed: must(designed) }, { headers: { "Cache-Control": "no-store" } });
});

const Input = z.object({
  id: z.uuid().optional(),
  series_id: z.uuid().nullable().default(null),
  name: z.string().trim().min(1, "Give the character a name.").max(60),
  narrator: z.boolean().default(false),
  model_id: z.string().max(60),
  voice: z.string().min(1).max(100),
  voice_name: z.string().max(60).default(""),
  directions: z.string().trim().max(600).default(""),
  emotion: z.enum(["", ...EMOTIONS]).default(""),
  speed: z.number().min(0.7).max(1.2).default(1),
  pitch: z.number().min(-8).max(8).default(0),
  effect: z.enum(["", ...VOICE_EFFECTS]).default(""),
  appearance: z.string().trim().max(1000).default(""),
  look_id: z.uuid().nullable().default(null),
  pronunciations: z.array(z.object({ from: z.string().trim().min(1).max(60), to: z.string().trim().min(1).max(60) })).max(40).default([]),
});

export const POST = route("characters", async (request) => {
  const { user, profile } = await requireUser();
  const { id, ...input } = await readJson(request, Input);
  await rateLimit(`characters:${user.id}`, 60, 30, "Wait a moment and try again.");
  const plan = await getPlan(profile);
  if (!plan.features.includes("characters")) throw locked(FEATURES.characters.label, await rankWith("characters"), FEATURES.characters.gain);
  const model = (await getMediaModels()).find((m) => m.id === input.model_id && m.enabled && m.endpoints.speech);
  if (!model || !mediaReady(model.provider)) throw new ApiError(404, "That voice isn't available any more. Pick another one.");
  if (model.min_rank > plan.rank) throw locked(model.name, model.min_rank, model.description);
  await checkVoice(model, input.voice, user.id);
  const db = adminClient();
  if (input.series_id) must(await db.from("series").select("id").eq("id", input.series_id).eq("user_id", user.id).single());
  if (input.look_id) must(await db.from("creations").select("id").eq("id", input.look_id).eq("user_id", user.id).eq("kind", "image").single());
  const { count } = await db.from("characters").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if (!id && (count ?? 0) >= 200) throw new ApiError(400, "You can save up to 200 characters. Delete some first.");
  const [saved] = must(
    id ? await db.from("characters").update(input).eq("id", id).eq("user_id", user.id).select("*") : await db.from("characters").insert({ ...input, user_id: user.id }).select("*"),
  );
  if (!saved) throw new ApiError(404, "That character no longer exists.");
  return Response.json({ character: saved });
});

export const DELETE = route("characters", async (request) => {
  const { user } = await requireUser();
  const id = z.uuid().parse(new URL(request.url).searchParams.get("id"));
  must(await adminClient().from("characters").delete().eq("id", id).eq("user_id", user.id).select("id"));
  return Response.json({ ok: true });
});
