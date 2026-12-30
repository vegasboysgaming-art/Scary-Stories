import { mediaReady, voicesFor } from "@/lib/media/registry";
import { requireUser } from "@/lib/server/auth";
import { ApiError, logError, rateLimit, route } from "@/lib/server/http";
import { explainMediaError, getMediaModels } from "@/lib/server/media";

export const GET = route("voices", async (request) => {
  const { user } = await requireUser();
  await rateLimit(`voices:${user.id}`, 60, 30, "Wait a moment and try again.");
  const model = (await getMediaModels()).find((m) => m.id === new URL(request.url).searchParams.get("model") && m.enabled && m.endpoints.speech);
  if (!model || !mediaReady(model.provider)) throw new ApiError(404, "That voice model isn't available.");
  try {
    return Response.json({ voices: await voicesFor(model) }, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (error) {
    await logError("voices", error);
    throw new ApiError(502, explainMediaError(error, model.name));
  }
});
