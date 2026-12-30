import { z } from "zod";
import { requireCommunity, profilePage, publicProfile } from "@/lib/server/community";
import { ApiError, readJson, route } from "@/lib/server/http";

/** With ?handle, someone's public page. Without, your own public name, or null if you haven't chosen one. */
export const GET = route("community", async (request) => {
  const { user } = await requireCommunity();
  const handle = new URL(request.url).searchParams.get("handle") ?? (await publicProfile(user.id))?.handle;
  return Response.json({ profile: handle ? await profilePage(user.id, handle.slice(0, 40)) : null });
});

const Input = z.object({
  handle: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/, "Use 3 to 24 letters, numbers or underscores."),
  display_name: z.string().trim().min(1, "Add the name to show.").max(60),
  bio: z.string().trim().max(300).default(""),
});
const RESERVED = ["admin", "administrator", "support", "moderator", "nova", "nova_ai", "novaai", "official", "staff", "help", "security"];

export const PUT = route("community", async (request) => {
  const { user, profile, db } = await requireCommunity();
  const input = await readJson(request, Input);
  if (RESERVED.includes(input.handle) && profile.role !== "admin") throw new ApiError(409, "That name is reserved. Pick another one.");
  const { error } = await db.from("public_profiles").upsert({ ...input, user_id: user.id });
  if (error?.code === "23505") throw new ApiError(409, "Someone already has that name. Pick another one.");
  if (error) throw new Error(`Database: ${error.message}`);
  return Response.json({ profile: await profilePage(user.id, input.handle) });
});

/** Leaves the community: removes the public name, posts and comments. Creations stay in the library. */
export const DELETE = route("community", async () => {
  const { user, db } = await requireCommunity();
  for (const [table, column] of [["follows", "follower_id"], ["post_likes", "user_id"], ["public_profiles", "user_id"]]) {
    const { error } = await db.from(table).delete().eq(column, user.id);
    if (error) throw new Error(`Database: ${error.message}`);
  }
  return Response.json({ ok: true });
});
