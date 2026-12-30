import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { MAX_MEMORIES } from "@/lib/server/chat";
import { ApiError, must, readJson, route } from "@/lib/server/http";

const COLUMNS = "id, content, status, created_at, updated_at";

export const GET = route("memories", async () => {
  const { supabase } = await requireUser();
  const memories = must(await supabase.from("memories").select(COLUMNS).order("updated_at", { ascending: false }).limit(500));
  return Response.json({ memories });
});

export const POST = route("memories", async (request) => {
  const { supabase, user } = await requireUser();
  const { content } = await readJson(
    request,
    z.object({ content: z.string().trim().min(1, "Write something to remember.").max(500, "Keep memories under 500 characters.") }),
  );
  const { count } = await supabase.from("memories").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_MEMORIES) throw new ApiError(400, "Memory is full. Delete some old memories first.");
  const memory = must(await supabase.from("memories").insert({ user_id: user.id, content }).select(COLUMNS).single());
  return Response.json({ memory });
});

export const DELETE = route("memories", async () => {
  const { supabase, user } = await requireUser();
  must(await supabase.from("memories").delete().eq("user_id", user.id).select("id"));
  return Response.json({ ok: true });
});
