import { postId, requireCommunity } from "@/lib/server/community";
import { ApiError, must, route } from "@/lib/server/http";

/** You can remove your own comments, and any comment on your own posts. */
export const DELETE = route<{ id: string }>("community", async (_request, { params }) => {
  const { user, db } = await requireCommunity();
  const id = postId((await params).id);
  const { data } = await db.from("post_comments").select("user_id, posts(user_id)").eq("id", id).maybeSingle();
  const owner = [data?.posts].flat()[0]?.user_id;
  if (!data || (data.user_id !== user.id && owner !== user.id)) throw new ApiError(404, "That comment is no longer here.");
  must(await db.from("post_comments").delete().eq("id", id).select("id"));
  return Response.json({ ok: true });
});
