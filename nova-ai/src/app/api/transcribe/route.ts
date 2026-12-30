import OpenAI from "openai";
import { explainProviderError } from "@/lib/ai";
import { apiKeyFor, isProviderConfigured } from "@/lib/ai/registry";
import { emptyUsage } from "@/lib/ai/types";
import { requireUser } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { recordUsage } from "@/lib/server/chat";
import { ApiError, logError, rateLimit, route } from "@/lib/server/http";
import { usedUp } from "@/lib/plans";

export const maxDuration = 60;
const MODEL = "gpt-4o-mini-transcribe";

/** Voice input for browsers without built-in speech recognition. */
export const POST = route("transcribe", async (request) => {
  const { user, profile } = await requireUser();
  if (!isProviderConfigured("openai")) throw new ApiError(501, "Voice input isn't available in this browser.");
  await rateLimit(`transcribe:${user.id}`, 3600, 60, "You've used voice input a lot this hour. Try again later.");
  const plan = await getPlan(profile);
  if (plan.limit !== null && plan.used >= plan.limit) throw new ApiError(402, `${usedUp(plan)} Voice input is paused until then.`, "credits");
  if (Number(request.headers.get("content-length") ?? 0) > 4_000_000) {
    throw new ApiError(413, "That recording is too long. Keep it under about three minutes.");
  }
  const audio = (await request.formData()).get("audio");
  if (!(audio instanceof File) || !audio.size) throw new ApiError(400, "No recording was received.");
  if (audio.size > 4_000_000) throw new ApiError(413, "That recording is too long. Keep it under about three minutes.");
  try {
    const result = await new OpenAI({ apiKey: apiKeyFor("openai") }).audio.transcriptions.create(
      { file: audio, model: MODEL },
      { signal: request.signal },
    );
    // Priced per minute rather than per token. Browsers record speech at roughly 32 kbit/s.
    const minutes = audio.size / 4_000 / 60;
    await recordUsage({
      userId: user.id,
      model: { provider: "openai", model_id: MODEL },
      kind: "transcription",
      usage: emptyUsage(),
      cost: minutes * 0.003,
    });
    return Response.json({ text: result.text });
  } catch (error) {
    await logError("transcribe", error, { userId: user.id });
    throw new ApiError(502, explainProviderError(error));
  }
});
