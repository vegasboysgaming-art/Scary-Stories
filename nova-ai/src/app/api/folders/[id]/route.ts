import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";

type Params = { id: string };

export const PATCH = route<Params>("folders", async (request, { params }) => {
  const { supabase } = await requireUser();
  const { name } = await readJson(request, z.object({ name: z.string().trim().min(1).max(80) }));
  if (!must(await supabase.from("folders").update({ name }).eq("id", z.uuid().parse((await params).id)).select("id")).length) throw new ApiError(404, "That folder no longer exists.");
  return Response.json({ ok: true });
});

/** Creations inside are kept; they just aren't in a folder any more. */
export const DELETE = route<Params>("folders", async (_request, { params }) => {
  const { supabase } = await requireUser();
  if (!must(await supabase.from("folders").delete().eq("id", z.uuid().parse((await params).id)).select("id")).length) throw new ApiError(404, "That folder no longer exists.");
  return Response.json({ ok: true });
});
