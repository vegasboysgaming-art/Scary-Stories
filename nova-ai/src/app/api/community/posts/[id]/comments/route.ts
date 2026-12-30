import { z } from "zod";
import { requireCommunity, requirePublicProfile, visiblePost } from "@/lib/server/community";
import { must, rateLimit, readJson, route } from "@/lib/server/http";
import { checkContent } from "@/lib/server/safety";
import type { PostComment } from "@/lib/types";

type Params = { id: string };
interface Row { id: string; body: string; created_at: string; user_id: string; public_profiles: { handle: string; display_name: string } }
const COLUMNS = "id, body, created_at, user_id, public_profiles(handle, display_name)";
const shape = (r: Row, me: string): PostComment => ({ id: r.id, body: r.body, created_at: r.created_at, ...r.public_profiles, mine: r.user_id === me });

export const GET = route<Params>("community", async (_request, { params }) => {
  const { user, db } = await requireCommunity();
  const { id } = await visiblePost(user.id, (await params).id);
  const rows = must(await db.from("post_comments").select(COLUMNS).eq("post_id", id).eq("hidden", false).order("created_at").limit(300)) as unknown as Row[];
  return Response.json({ comments: rows.map((r) => shape(r, user.id)) });
});

export const POST = route<Params>("community", async (request, { params }) => {
  const { user, db } = await requireCommunity();
  const { body } = await readJson(request, z.object({ body: z.string().trim().min(1, "Write something first.").max(1000) }));
  await requirePublicProfile(user.id);
  await rateLimit(`comment:${user.id}`, 60, 10, "You're commenting very quickly. Wait a minute.");
  const { id } = await visiblePost(user.id, (await params).id);
  await checkContent(user.id, "a public comment", [body]);
  const [row] = must(await db.from("post_comments").insert({ post_id: id, user_id: user.id, body }).select(COLUMNS)) as unknown as Row[];
  return Response.json({ comment: shape(row, user.id) });
});
