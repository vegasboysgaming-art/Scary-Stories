import { z } from "zod";
import { audit } from "@/lib/server/admins";
import { requireAdmin } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import { adminClient } from "@/lib/supabase/admin";

/** Hides what was reported, or puts it back and closes the report. Applies to every report about the same thing. */
export const PATCH = route<{ id: string }>("admin", async (request, { params }) => {
  const { user } = await requireAdmin();
  const { status } = await readJson(request, z.object({ status: z.enum(["removed", "dismissed"]) }));
  const db = adminClient();
  const { data: report } = await db.from("reports").select("post_id, comment_id").eq("id", z.uuid().parse((await params).id)).maybeSingle();
  if (!report) throw new ApiError(404, "That report no longer exists.");
  const [table, column, id] = report.post_id ? ["posts", "post_id", report.post_id] : ["post_comments", "comment_id", report.comment_id];
  must(await db.from(table).update({ hidden: status === "removed" }).eq("id", id).select("id"));
  must(await db.from("reports").update({ status }).eq(column, id).select("id"));
  await audit(user.id, `report.${status}`, `${table}/${id}`);
  return Response.json({ ok: true });
});
