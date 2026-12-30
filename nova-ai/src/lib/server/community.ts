import "server-only";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import type { CommunityProfile, Post } from "@/lib/types";
import { requireUser } from "./auth";
import { ApiError, must } from "./http";
import { requireTool } from "./settings";

export async function requireCommunity() {
  const session = await requireUser();
  await requireTool("community");
  return { ...session, db: adminClient() };
}

export async function publicProfile(userId: string) {
  const { data, error } = await adminClient().from("public_profiles").select("user_id, handle, display_name, bio").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Database: ${error.message}`);
  return data as { user_id: string; handle: string; display_name: string; bio: string } | null;
}

/** People choose a public name before anything of theirs can be seen by others. */
export async function requirePublicProfile(userId: string) {
  const profile = await publicProfile(userId);
  if (!profile) throw new ApiError(409, "Choose a public name first.", "profile");
  return profile;
}

export const postId = (value: string) => {
  const id = z.uuid().safeParse(value);
  if (!id.success) throw new ApiError(404, "This post is no longer here.");
  return id.data;
};

export async function feed(options: { viewer: string; tab?: string; handle?: string; kind?: string; post?: string; offset?: number; limit?: number }) {
  const rows = must(
    await adminClient().rpc("community_feed", {
      p_viewer: options.viewer, p_tab: options.tab ?? "latest", p_handle: options.handle ?? null, p_kind: options.kind ?? null, p_post: options.post ?? null,
      p_limit: options.limit ?? 24, p_offset: options.offset ?? 0,
    }),
  ) as (Post & { likes: number | string; comments: number | string })[];
  return rows.map((r) => ({ ...r, likes: Number(r.likes), comments: Number(r.comments) })) as Post[];
}

/** A post the viewer may see, or a 404. */
export async function visiblePost(viewer: string, id: string) {
  const [post] = await feed({ viewer, post: postId(id), limit: 1 });
  if (!post) throw new ApiError(404, "This post is no longer here.");
  return post;
}

export async function profilePage(viewer: string, handle: string): Promise<CommunityProfile> {
  const db = adminClient();
  const { data: p, error } = await db.from("public_profiles").select("user_id, handle, display_name, bio, profiles!public_profiles_user_id_fkey!inner(status)").eq("handle", handle.toLowerCase()).maybeSingle();
  if (error) throw new Error(`Database: ${error.message}`);
  const status = [p?.profiles].flat()[0]?.status;
  if (!p || status !== "active") throw new ApiError(404, "Nobody here has that name.");
  const count = async (column: "follower_id" | "followee_id") =>
    (await db.from("follows").select("follower_id", { count: "exact", head: true }).eq(column, p.user_id)).count ?? 0;
  const [followers, following, mine] = await Promise.all([
    count("followee_id"),
    count("follower_id"),
    db.from("follows").select("follower_id").eq("follower_id", viewer).eq("followee_id", p.user_id).maybeSingle(),
  ]);
  return { handle: p.handle, display_name: p.display_name, bio: p.bio, followers, following, followed: Boolean(mine.data), me: p.user_id === viewer };
}
