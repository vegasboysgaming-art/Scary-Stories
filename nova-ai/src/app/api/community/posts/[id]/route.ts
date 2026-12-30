import { postId, requireCommunity, visiblePost } from "@/lib/server/community";
import { ApiError, must, route } from "@/lib/server/http";

type Params = { id: string };

export const GET = route<Params>("community", async (_request, { params }) => {
  const { user } = await requireCommunity();
  return Response.json({ post: await visiblePost(user.id, (await params).id) });
});

export const DELETE = route<Params>("community", async (_request, { params }) => {
  const { user, db } = await requireCommunity();
  if (!must(await db.from("posts").delete().eq("id", postId((await params).id)).eq("user_id", user.id).select("id")).length) throw new ApiError(404, "This post is no longer here.");
  return Response.json({ ok: true });
});
