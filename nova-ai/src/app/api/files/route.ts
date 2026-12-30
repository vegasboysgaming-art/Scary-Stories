import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { BUCKET, parseFile } from "@/lib/server/files";
import { ApiError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { getSettings } from "@/lib/server/settings";
import type { AttachmentRef } from "@/lib/types";

export const maxDuration = 60;

const Input = z.object({ id: z.uuid(), name: z.string().trim().min(1).max(255) });

/**
 * The browser uploads straight to private storage (so large files never pass through
 * this server's request limit), then calls this to check and read the file.
 */
export const POST = route("files", async (request) => {
  const { supabase, user } = await requireUser();
  const { id, name } = await readJson(request, Input);
  if (!(await getSettings()).uploads_enabled) throw new ApiError(403, "File uploads are turned off.");
  await rateLimit(`files:${user.id}`, 3600, 120, "You've uploaded a lot of files this hour. Try again later.");

  const path = `${user.id}/${id}`;
  // Downloaded as the user, so storage rules decide whether they may read it.
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw new ApiError(404, "The upload didn't finish. Please try again.");

  try {
    const bytes = new Uint8Array(await data.arrayBuffer());
    const parsed = await parseFile(bytes, name);
    must(
      await adminClient()
        .from("attachments")
        .insert({
          id,
          user_id: user.id,
          name,
          mime: parsed.mime,
          size: bytes.length,
          kind: parsed.kind,
          storage_path: path,
          extracted_text: parsed.text,
          page_count: parsed.pages,
        })
        .select("id"),
    );
    const ref: AttachmentRef = { id, name, mime: parsed.mime, size: bytes.length, kind: parsed.kind, pages: parsed.pages };
    return Response.json(ref);
  } catch (error) {
    await adminClient().storage.from(BUCKET).remove([path]);
    throw error;
  }
});
