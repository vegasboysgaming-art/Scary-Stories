import { NextResponse } from "next/server";
import { z } from "zod";
import { extensionOf } from "@/lib/media/inputs";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { ApiError, route } from "@/lib/server/http";
import { CREATIONS } from "@/lib/server/media";

type Params = { id: string };

/** Sends people to a short-lived link for a file that's theirs, or that its owner has posted to the community. */
export const GET = route<Params>("media", async (request, { params }) => {
  const { user, profile } = await requireUser();
  const id = z.uuid().safeParse((await params).id);
  const { data: file } = id.success
    ? await adminClient().from("creations").select("user_id, title, mime, storage_path, posts(hidden)").eq("id", id.data).maybeSingle()
    : { data: null };
  // One creation has at most one post, which the client may give as an object or a list.
  const post = [file?.posts].flat()[0] as { hidden: boolean } | undefined;
  const allowed = file && (file.user_id === user.id || (post && (!post.hidden || profile.role === "admin")));
  if (!allowed || !file.storage_path) throw new ApiError(404, "File not found.");
  const name = `${file.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "nova"}.${extensionOf(file.mime)}`;
  const download = new URL(request.url).searchParams.has("download");
  const { data, error } = await adminClient().storage.from(CREATIONS).createSignedUrl(file.storage_path, 3600, download ? { download: name } : undefined);
  if (error) throw new ApiError(404, "File not found.");
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": download ? "no-store" : "private, max-age=3000" } });
});
