import { z } from "zod";
import { requireCommunity, visiblePost } from "@/lib/server/community";
import { rateLimit, readJson, route } from "@/lib/server/http";

export const PUT = route<{ id: string }>("community", async (request, { params }) => {
  const { user, db } = await requireCommunity();
  const { liked } = await readJson(request, z.object({ liked: z.boolean() }));
  await rateLimit(`like:${user.id}`, 60, 60, "Slow down a little.");
  const { id } = await visiblePost(user.id, (await params).id);
  const row = { post_id: id, user_id: user.id };
  const { error } = liked ? await db.from("post_likes").upsert(row) : await db.from("post_likes").delete().match(row);
  if (error) throw new Error(`Database: ${error.message}`);
  return Response.json({ ok: true });
});
