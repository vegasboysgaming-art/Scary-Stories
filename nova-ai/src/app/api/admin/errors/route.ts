import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/server/auth";
import { must, readJson, route } from "@/lib/server/http";

/** Marks one error, or all open errors, as resolved. */
export const PATCH = route("admin", async (request) => {
  await requireAdmin();
  const { id, resolved } = await readJson(request, z.object({ id: z.number().int().optional(), resolved: z.boolean() }));
  const query = adminClient().from("error_logs").update({ resolved });
  must(await (id ? query.eq("id", id) : query.eq("resolved", !resolved)).select("id"));
  return Response.json({ ok: true });
});
