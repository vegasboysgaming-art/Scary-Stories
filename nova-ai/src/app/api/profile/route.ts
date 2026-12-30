import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { must, readJson, route } from "@/lib/server/http";

const Patch = z
  .object({
    display_name: z.string().trim().max(80),
    default_model_id: z.uuid().nullable(),
    instructions_enabled: z.boolean(),
    about_you: z.string().max(3000),
    response_style: z.string().max(3000),
    memory_enabled: z.boolean(),
    memory_auto_save: z.boolean(),
    voice_uri: z.string().max(300),
  })
  .partial()
  .strict();

export const PATCH = route("profile", async (request) => {
  const { supabase, user } = await requireUser();
  const patch = await readJson(request, Patch);
  must(await supabase.from("profiles").update(patch).eq("id", user.id).select("id"));
  return Response.json({ ok: true });
});
