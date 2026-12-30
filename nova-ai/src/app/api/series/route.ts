import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, rateLimit, readJson, route } from "@/lib/server/http";

const Input = z.object({ id: z.uuid().optional(), name: z.string().trim().min(1, "Give the series a name.").max(80), notes: z.string().trim().max(4000).default("") });

export const POST = route("series", async (request) => {
  const { supabase, user } = await requireUser();
  const { id, ...input } = await readJson(request, Input);
  await rateLimit(`series:${user.id}`, 60, 20, "Wait a moment and try again.");
  const [series] = must(
    id ? await supabase.from("series").update(input).eq("id", id).select("id, name, notes") : await supabase.from("series").insert({ ...input, user_id: user.id }).select("id, name, notes"),
  );
  if (!series) throw new ApiError(404, "That series no longer exists.");
  return Response.json({ series });
});

/** Removes a series. Its characters and films stay. */
export const DELETE = route("series", async (request) => {
  const { supabase } = await requireUser();
  must(await supabase.from("series").delete().eq("id", z.uuid().parse(new URL(request.url).searchParams.get("id"))).select("id"));
  return Response.json({ ok: true });
});
