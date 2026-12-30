import { z } from "zod";
import { imageSize, sniffMedia } from "@/lib/media/inputs";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { CREATION_COLUMNS, CREATIONS } from "@/lib/server/media";
import { getSettings } from "@/lib/server/settings";

const Input = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(200),
  /** Where it came from: a file, or something made in the browser such as a video export. */
  tool: z.enum(["upload", "export", "enhance"]).default("upload"),
  /** Tells a voice recording from a video, which look the same in WebM and MP4 files. */
  audio: z.boolean().default(false),
  duration: z.number().min(0).max(86_400).optional(),
  width: z.number().int().min(1).max(20_000).optional(),
  height: z.number().int().min(1).max(20_000).optional(),
});

/** The browser puts the file straight into private storage, then calls this to have it checked and listed. */
export const POST = route("upload", async (request) => {
  const { supabase, user } = await requireUser();
  const input = await readJson(request, Input);
  if (input.tool === "upload" && !(await getSettings()).uploads_enabled) throw new ApiError(403, "File uploads are turned off.");
  await rateLimit(`upload:${user.id}`, 3600, 120, "You've uploaded a lot of files this hour. Try again later.");

  const path = `${user.id}/${input.id}`;
  const storage = adminClient().storage.from(CREATIONS);
  // Asked as the user, so storage rules decide whether it's theirs.
  const { data: link, error } = await supabase.storage.from(CREATIONS).createSignedUrl(path, 60);
  if (error) throw new ApiError(404, "The upload didn't finish. Please try again.");
  const head = await fetch(link.signedUrl, { headers: { Range: "bytes=0-262143" } });
  const bytes = new Uint8Array(await head.arrayBuffer());
  const size = Number(head.headers.get("content-range")?.split("/")[1] ?? bytes.length);
  const type = sniffMedia(bytes, input.audio ? "audio/" : "");
  if (!head.ok || !type) {
    await storage.remove([path]);
    throw new ApiError(415, `${input.name} isn't a supported type. Use PNG, JPG, WebP, GIF, MP4, WebM, MOV, MP3, WAV, M4A, OGG or FLAC.`);
  }
  const measured = type.kind === "image" ? imageSize(bytes) : null;
  const [creation] = must(
    await adminClient()
      .from("creations")
      .insert({
        id: input.id, user_id: user.id, kind: type.kind, tool: input.tool, title: input.name, storage_path: path, mime: type.mime, bytes: size,
        width: measured?.width ?? input.width ?? null, height: measured?.height ?? input.height ?? null, duration: input.duration ?? null,
      })
      .select(CREATION_COLUMNS),
  );
  return Response.json({ creation });
});
