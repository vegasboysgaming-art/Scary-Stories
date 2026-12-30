import "server-only";
import { cache } from "react";
import { voicesFor } from "@/lib/media/registry";
import type { MediaModel } from "@/lib/media/types";
import { eligible } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import type { Character, MediaModelOption, PlanStatus, Voice } from "@/lib/types";
import { baseVoice, castVoices, fromProfile, type VoiceChoice } from "@/lib/voices";
import { ApiError, must } from "./http";
import { getMediaModels } from "./media";

/** The provider's voices for a model. ElevenLabs answers per account, so this is asked once per request. */
export const liveVoices = cache(async (modelId: string): Promise<Voice[]> => {
  const model = (await getMediaModels()).find((m) => m.id === modelId);
  return model ? voicesFor(model) : [];
});

export const toChoice = (c: Character): VoiceChoice => ({
  model: c.model_id, voice: c.voice, voiceName: c.voice_name, directions: c.directions, emotion: c.emotion, speed: c.speed, pitch: c.pitch, effect: c.effect,
  pronunciations: c.pronunciations,
});

/** Only listed voices and the person's own designed ones. Someone else's designed voice is never usable. */
export async function checkVoice(model: MediaModel, voice: string, userId: string) {
  if ((await liveVoices(model.id)).some((v) => v.id === voice)) return;
  const own = must(await adminClient().from("designed_voices").select("id").eq("voice", voice).eq("user_id", userId).eq("model_id", model.id));
  if (!own.length) throw new ApiError(404, "That voice isn't available any more. Pick another one.");
}

/** Gives everyone who hasn't got a voice a different one from the library, with the best voice model on the plan. */
export async function assignVoices(people: { key: string; category: string }[], models: MediaModelOption[], plan: PlanStatus): Promise<Record<string, VoiceChoice>> {
  const model = eligible(models, "speech", plan)[0];
  if (!model) return {};
  const live = model.options.voices === "eleven" ? await liveVoices(model.id) : [];
  const cast = castVoices(people, plan.rank);
  return Object.fromEntries(
    people.map(({ key }) => [key, fromProfile(cast[key], model, baseVoice(cast[key], model, live) ?? live[0]?.id ?? "")]),
  );
}
