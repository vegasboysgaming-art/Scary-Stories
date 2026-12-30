import { timingSafeEqual } from "node:crypto";
import { ApiError, route } from "@/lib/server/http";
import { sweepJobs } from "@/lib/server/media";

export const maxDuration = 300;

/** Finishes generations and films whose owner closed the page. Vercel calls this on a schedule with CRON_SECRET. */
export const GET = route("cron", async (request) => {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new ApiError(404, "Not found.");
  return Response.json({ checked: await sweepJobs() });
});
