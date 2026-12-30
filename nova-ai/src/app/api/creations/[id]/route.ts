import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import { CREATION_COLUMNS, removeCreations } from "@/lib/server/media";

type Params = { id: string };
const idOf = async (params: Promise<Params>) => {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw new ApiError(404, "This creation doesn't exist.");
  return id.data;
};

export const GET = route<Params>("creations", async (_request, { params }) => {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("creations").select(`${CREATION_COLUMNS}, content`).eq("id", await idOf(params)).eq("user_id", user.id).maybeSingle();
  if (!data) throw new ApiError(404, "This creation doesn't exist.");
  return Response.json({ creation: data });
});

const Patch = z
  .object({ title: z.string().trim().min(1).max(200), folder_id: z.uuid().nullable(), content: z.record(z.string(), z.unknown()) })
  .partial()
  .strict();

export const PATCH = route<Params>("creations", async (request, { params }) => {
  const { supabase, user } = await requireUser();
  const patch = await readJson(request, Patch);
  const { data, error } = await supabase
    .from("creations")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", await idOf(params))
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();
  if (error?.code === "23503") throw new ApiError(404, "That folder no longer exists.");
  if (error?.code === "23514") throw new ApiError(413, "This project is too big to save. Split it into smaller ones.");
  if (error) throw new Error(`Database: ${error.message}`);
  if (!data) throw new ApiError(404, "This creation doesn't exist.");
  return Response.json({ ok: true });
});

export const DELETE = route<Params>("creations", async (_request, { params }) => {
  const { user } = await requireUser();
  const id = await idOf(params);
  const rows = must(await adminClient().from("creations").select("id").eq("id", id).eq("user_id", user.id));
  if (!rows.length) throw new ApiError(404, "This creation doesn't exist.");
  await removeCreations([id]);
  return Response.json({ ok: true });
});
