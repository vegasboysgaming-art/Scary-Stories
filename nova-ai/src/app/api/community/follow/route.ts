import { z } from "zod";
import { requireCommunity } from "@/lib/server/community";
import { ApiError, rateLimit, readJson, route } from "@/lib/server/http";

export const PUT = route("community", async (request) => {
  const { user, db } = await requireCommunity();
  const { handle, following } = await readJson(request, z.object({ handle: z.string().max(40), following: z.boolean() }));
  await rateLimit(`follow:${user.id}`, 60, 30, "Slow down a little.");
  const { data: person } = await db.from("public_profiles").select("user_id").eq("handle", handle).maybeSingle();
  if (!person) throw new ApiError(404, "Nobody here has that name.");
  if (person.user_id === user.id) throw new ApiError(400, "You can't follow yourself.");
  const row = { follower_id: user.id, followee_id: person.user_id };
  const { error } = following ? await db.from("follows").upsert(row) : await db.from("follows").delete().match(row);
  if (error) throw new Error(`Database: ${error.message}`);
  return Response.json({ ok: true });
});
