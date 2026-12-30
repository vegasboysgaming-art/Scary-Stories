import { z } from "zod";
import { designVoice, keepVoice } from "@/lib/media/providers/elevenlabs";
import { mediaReady } from "@/lib/media/registry";
import { creditCost, FEATURES } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { outOfCredits, settleCredits } from "@/lib/server/chat";
import { ApiError, logError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { explainMediaError, getMediaModels, toMediaOption } from "@/lib/server/media";
import { locked, rankWith } from "@/lib/server/quality";
import { checkContent } from "@/lib/server/safety";
import { requireTool } from "@/lib/server/settings";

export const maxDuration = 120;

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("try"), description: z.string().trim().min(20, "Describe the voice in a little more detail.").max(1000), text: z.string().trim().max(1000).default("") }),
  z.object({ action: z.literal("keep"), id: z.string().max(100), name: z.string().trim().min(1, "Give the voice a name.").max(60), description: z.string().trim().min(20).max(1000) }),
]);

/** Designs an original voice from words alone. There is no way to upload a recording of a person. */
export const POST = route("voices", async (request) => {
  const { user, profile } = await requireUser();
  const input = await readJson(request, Input);
  await requireTool("audio");
  await rateLimit(`design:${user.id}`, 3600, 30, "You've tried a lot of voices this hour. Try again later.");
  const [plan, models] = await Promise.all([getPlan(profile), getMediaModels()]);
  if (!plan.features.includes("voice_design")) throw locked(FEATURES.voice_design.label, await rankWith("voice_design"), FEATURES.voice_design.gain);
  const model = models.find((m) => m.enabled && m.options.design && m.min_rank <= plan.rank && mediaReady(m.provider));
  if (!model) throw new ApiError(503, "Voice design needs an ElevenLabs key.", "setup");
  await checkContent(user.id, "a new voice", input.action === "try" ? [input.description, input.text] : [input.name, input.description]);
  const db = adminClient();
  try {
    if (input.action === "keep") {
      const voice = await keepVoice(input.id, input.name, input.description);
      const [saved] = must(await db.from("designed_voices").insert({ user_id: user.id, model_id: model.id, voice, name: input.name, description: input.description }).select("id, model_id, voice, name, description"));
      return Response.json({ voice: saved });
    }
    const cost = 3 * creditCost(toMediaOption(model), { characters: Math.max(input.text.length, 300) });
    const [hold] = must(await db.rpc("hold_credits", { p_user: user.id, p_kind: "audio", p_amount: cost, p_count: 1, p_unlimited: profile.role === "admin", p_reply: false })) as { outcome: string; ids: string[] }[];
    if (hold.outcome !== "ok") throw outOfCredits(plan);
    try {
      const previews = await designVoice(input.description, input.text);
      await settleCredits(hold.ids[0], cost, user.id);
      return Response.json({ previews, plan: await getPlan(profile) });
    } catch (error) {
      await settleCredits(hold.ids[0], 0, user.id);
      throw error;
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    await logError("voices", error, { userId: user.id });
    throw new ApiError(502, explainMediaError(error, "ElevenLabs"));
  }
});
