import { requireUser } from "@/lib/server/auth";
import { must, route } from "@/lib/server/http";

export const GET = route("search", async (request) => {
  const { supabase } = await requireUser();
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (query.length < 2) return Response.json({ results: [] });
  return Response.json({ results: must(await supabase.rpc("search_conversations", { p_query: query })) });
});
