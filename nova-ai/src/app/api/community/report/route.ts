import { z } from "zod";
import { requireCommunity, visiblePost } from "@/lib/server/community";
import { ApiError, rateLimit, readJson, route } from "@/lib/server/http";

const Input = z
  .object({ post_id: z.uuid().optional(), comment_id: z.uuid().optional(), reason: z.string().trim().min(1, "Say what's wrong with it.").max(500) })
  .refine((v) => Boolean(v.post_id) !== Boolean(v.comment_id), "Choose what to report.");

export const POST = route("community", async (request) => {
  const { user, db } = await requireCommunity();
  const input = await readJson(request, Input);
  await rateLimit(`report:${user.id}`, 3600, 20, "You've sent a lot of reports. Try again later.");
  if (input.post_id) await visiblePost(user.id, input.post_id);
  else {
    const { data } = await db.from("post_comments").select("post_id").eq("id", input.comment_id!).eq("hidden", false).maybeSingle();
    if (!data) throw new ApiError(404, "That comment is no longer here.");
    await visiblePost(user.id, data.post_id);
  }
  const { error } = await db.from("reports").insert({ ...input, reporter_id: user.id });
  // Reporting the same thing twice changes nothing.
  if (error && error.code !== "23505") throw new Error(`Database: ${error.message}`);
  return Response.json({ ok: true });
});
