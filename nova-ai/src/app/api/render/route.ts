import { after } from "next/server";
import { z } from "zod";
import { FRAME, Mix, Timeline, totalSeconds } from "@/lib/timeline";
import { requireUser } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { VOICE_EFFECTS } from "@/lib/server/ffmpeg";
import { ApiError, logError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { dispatch, enqueueLocal } from "@/lib/server/media";

export const maxDuration = 300;

/** Work this server does itself with ffmpeg: rendering an edit, tidying a sound, or changing a video's shape. No credits. */
const Input = z.discriminatedUnion("do", [
  z.object({ do: z.literal("render"), title: z.string().trim().max(200).default("Edited video"), timeline: Timeline }),
  z.object({ do: z.literal("mix"), title: z.string().trim().max(200).default("Story audio"), audio: Mix }),
  z.object({
    do: z.literal("sound"), title: z.string().trim().max(200).default("Edited sound"), id: z.uuid(),
    edit: z.object({
      from: z.number().min(0).optional(), to: z.number().min(0).optional(), volume: z.number().min(0).max(4).optional(), fadeIn: z.number().min(0).max(20).optional(),
      fadeOut: z.number().min(0).max(20).optional(), speed: z.number().min(0.5).max(2).optional(), pitch: z.number().min(-12).max(12).optional(), effect: z.enum(VOICE_EFFECTS).optional(),
      denoise: z.boolean().optional(), trimSilence: z.boolean().optional(), level: z.boolean().optional(),
    }),
  }),
  z.object({
    do: z.literal("reshape"), title: z.string().trim().max(200).default("Exported video"), id: z.uuid(), aspect: z.enum(["16:9", "9:16", "1:1"]),
    height: z.union([z.literal(480), z.literal(720), z.literal(1080), z.literal(1440), z.literal(2160)]), fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).optional(), fit: z.enum(["cover", "contain"]).default("cover"),
  }),
]);

export const POST = route("render", async (request) => {
  const { supabase, user, profile } = await requireUser();
  const input = await readJson(request, Input);
  await rateLimit(`render:${user.id}`, 60, 20, "Wait a moment and try again.");
  const plan = await getPlan(profile);
  if (plan.storage_limit_mb !== null && plan.storage_used >= plan.storage_limit_mb * 1e6) throw new ApiError(402, "Your storage is full. Delete some creations or choose a bigger plan.", "credits");
  const ids = input.do === "render" ? [...new Set([...input.timeline.clips, ...input.timeline.audio].map((x) => x.id))] : input.do === "mix" ? [...new Set(input.audio.map((x) => x.id))] : [input.id];
  const found = (
    await Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, async (_, i) => must(await supabase.from("creations").select("id, width, height").eq("user_id", user.id).eq("status", "ready").in("id", ids.slice(i * 100, i * 100 + 100)))))
  ).flat() as { id: string; width: number | null; height: number | null }[];
  if (found.length < ids.length) throw new ApiError(404, "One of the files used here is no longer in your library.");
  if (input.do === "render" && totalSeconds(input.timeline.clips) > 900) throw new ApiError(400, "Videos can be up to 15 minutes long.");
  if (input.do === "mix" && Math.max(...input.audio.map((a) => a.at + (a.to - a.from) / a.tempo)) > 3600) throw new ApiError(400, "Recordings can be up to an hour long.");
  if (input.do === "reshape") {
    // Making it bigger here would only stretch it. Upscaling is a separate tool.
    const [width, height] = FRAME[input.aspect][input.height];
    if (Math.min(width, height) > Math.min(found[0].width ?? 0, found[0].height ?? 0) * 1.05) throw new ApiError(400, "That's larger than the video itself. Upscale it first.");
  }
  const { do: kind, title, ...rest } = input;
  const creation = await enqueueLocal({ id: user.id }, plan, {
    local: (kind === "reshape" ? { do: kind, ...rest, size: FRAME[input.do === "reshape" ? input.aspect : "16:9"][input.do === "reshape" ? input.height : 480] } : { do: kind, ...rest }) as never,
    kind: kind === "sound" || kind === "mix" ? "audio" : "video", tool: kind, title: title || "Untitled", params: kind === "render" || kind === "mix" ? {} : { sources: ids },
  });
  after(() => dispatch().catch((e) => logError("jobs", e, { userId: user.id })));
  return Response.json({ creations: [creation] });
});
