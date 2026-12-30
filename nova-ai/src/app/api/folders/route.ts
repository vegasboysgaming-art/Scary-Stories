import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";

export const GET = route("folders", async () => {
  const { supabase } = await requireUser();
  return Response.json({ folders: must(await supabase.from("folders").select("id, name").order("name")) });
});

export const POST = route("folders", async (request) => {
  const { supabase, user } = await requireUser();
  const { name } = await readJson(request, z.object({ name: z.string().trim().min(1, "Name the folder.").max(80) }));
  const { count } = await supabase.from("folders").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= 200) throw new ApiError(400, "You can have up to 200 folders.");
  const [folder] = must(await supabase.from("folders").insert({ name, user_id: user.id }).select("id, name"));
  return Response.json({ folder });
});
