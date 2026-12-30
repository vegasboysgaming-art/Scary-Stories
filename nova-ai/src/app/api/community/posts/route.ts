import { z } from "zod";
import { feed, requireCommunity, requirePublicProfile } from "@/lib/server/community";
import { ApiError, rateLimit, readJson, route } from "@/lib/server/http";
import { checkContent } from "@/lib/server/safety";

const Query = z.object({
  tab: z.enum(["trending", "latest", "following"]).default("trending"),
  kind: z.enum(["image", "video", "audio", "music"]).optional(),
  handle: z.string().max(40).optional(),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
});

export const GET = route("community", async (request) => {
  const { user } = await requireCommunity();
  const query = Query.parse(Object.fromEntries(new URL(request.url).searchParams));
  const posts = await feed({ ...query, viewer: user.id, limit: 25 });
  return Response.json({ posts: posts.slice(0, 24), more: posts.length > 24 });
});

const Input = z.object({ creation_id: z.uuid(), caption: z.string().trim().max(500).default(""), show_prompt: z.boolean().default(false) });

export const POST = route("community", async (request) => {
  const { user, db } = await requireCommunity();
  const input = await readJson(request, Input);
  await requirePublicProfile(user.id);
  await rateLimit(`post:${user.id}`, 86_400, 30, "You can post 30 times a day.");
  const { data: creation } = await db.from("creations").select("kind, title, status, storage_path").eq("id", input.creation_id).eq("user_id", user.id).maybeSingle();
  if (!creation) throw new ApiError(404, "That creation is no longer in your library.");
  if (creation.status !== "ready" || !creation.storage_path) throw new ApiError(400, "Only finished images, videos and audio can be posted.");
  await checkContent(user.id, "a public post", [creation.title, input.caption]);
  const { data, error } = await db.from("posts").insert({ ...input, user_id: user.id }).select("id").single();
  if (error?.code === "23505") throw new ApiError(409, "You've already posted this.");
  if (error) throw new Error(`Database: ${error.message}`);
  return Response.json({ id: data.id });
});
