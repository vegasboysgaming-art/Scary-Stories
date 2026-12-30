import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { deleteAttachments } from "@/lib/server/cleanup";
import { BUCKET } from "@/lib/server/files";
import { ApiError, route } from "@/lib/server/http";

type Params = { id: string };

/** Sends the owner to a short-lived link for their file. */
export const GET = route<Params>("file", async (_request, { params }) => {
  const { supabase } = await requireUser();
  const id = z.uuid().safeParse((await params).id);
  const { data: file } = id.success
    ? await supabase.from("attachments").select("name, kind, storage_path").eq("id", id.data).maybeSingle()
    : { data: null };
  if (!file) throw new ApiError(404, "File not found.");
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(file.storage_path, 300, file.kind === "image" ? undefined : { download: file.name });
  if (error) throw new ApiError(404, "File not found.");
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "private, max-age=240" } });
});

/** For files removed from the message box before sending. */
export const DELETE = route<Params>("file", async (_request, { params }) => {
  const { user } = await requireUser();
  await deleteAttachments(user.id, [z.uuid().parse((await params).id)]);
  return Response.json({ ok: true });
});
