import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";

type Params = { id: string };

/** Edits a memory, or approves one the assistant suggested by setting it active. */
export const PATCH = route<Params>("memory", async (request, { params }) => {
  const { supabase } = await requireUser();
  const patch = await readJson(
    request,
    z.object({ content: z.string().trim().min(1, "A memory can't be empty.").max(500), status: z.literal("active") }).partial(),
  );
  const rows = must(
    await supabase
      .from("memories")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", z.uuid().parse((await params).id))
      .select("id, content, status, created_at, updated_at"),
  );
  if (!rows.length) throw new ApiError(404, "That memory no longer exists.");
  return Response.json({ memory: rows[0] });
});

export const DELETE = route<Params>("memory", async (_request, { params }) => {
  const { supabase } = await requireUser();
  must(await supabase.from("memories").delete().eq("id", z.uuid().parse((await params).id)).select("id"));
  return Response.json({ ok: true });
});
