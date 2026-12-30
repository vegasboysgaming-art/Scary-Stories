import { api, newId } from "./api";
import { createClient } from "./supabase/client";
import type { AttachmentRef } from "./types";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_SIDE = 2000;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Phone photos are far larger than any model needs, so shrink them before uploading. */
async function prepareImage(file: File): Promise<Blob> {
  if (file.type === "image/gif" && file.size < 3_500_000) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} couldn't be opened. Try a JPG or PNG.`);
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const sendable = ["image/png", "image/jpeg", "image/webp"].includes(file.type);
  if (scale === 1 && sendable && file.size < 3_500_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  // JPEG has no transparency; without this, transparent areas would turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error(`${file.name} couldn't be processed.`);
  return blob;
}

export async function uploadFile(file: File, userId: string): Promise<AttachmentRef> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is over 25 MB. Try a smaller file.`);
  let blob: Blob = file;
  let type = "text/plain";
  if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
    blob = await prepareImage(file);
    type = blob.type;
  } else if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
    type = "application/pdf";
  } else if (/\.docx$/i.test(file.name)) {
    type = DOCX;
  } else if (/\.xlsx$/i.test(file.name)) {
    type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  const id = newId();
  const { error } = await createClient()
    .storage.from("attachments")
    // Storage goes by the type on the blob itself, and devices label the same file differently.
    .upload(`${userId}/${id}`, new Blob([blob], { type }));
  if (error) throw new Error(`${file.name} didn't upload. Check your connection and try again.`);
  return api<AttachmentRef>("/api/files", { method: "POST", body: { id, name: file.name.slice(0, 255) || "File" } });
}
