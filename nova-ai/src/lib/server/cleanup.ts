import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { closeBilling } from "./billing";
import { BUCKET } from "./files";
import { must } from "./http";

/** Deletes attachment rows and their stored files. Pass no ids to delete everything the user has uploaded. */
export async function deleteAttachments(userId: string, ids?: string[]) {
  const db = adminClient();
  for (;;) {
    let query = db.from("attachments").select("id, storage_path").eq("user_id", userId).limit(100);
    if (ids) query = query.in("id", ids.slice(0, 500));
    const rows = must(await query);
    if (!rows.length) return;
    const { error } = await db.storage.from(BUCKET).remove(rows.map((r) => r.storage_path));
    if (error) throw new Error(`Storage: ${error.message}`);
    must(await db.from("attachments").delete().in("id", rows.map((r) => r.id)).select("id"));
  }
}

/** Removes every trace of a user: subscription and files first, then the account, which cascades to all their rows. */
export async function deleteAccount(userId: string) {
  const db = adminClient();
  await closeBilling(userId);
  await deleteAttachments(userId);
  const { data: strays } = await db.storage.from(BUCKET).list(userId, { limit: 1000 });
  if (strays?.length) await db.storage.from(BUCKET).remove(strays.map((f) => `${userId}/${f.name}`));
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Auth: ${error.message}`);
}
