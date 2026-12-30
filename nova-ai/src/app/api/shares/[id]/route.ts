import { requireUser } from "@/lib/server/auth";
import { must, route } from "@/lib/server/http";

export const DELETE = route<{ id: string }>("share", async (_request, { params }) => {
  const { supabase } = await requireUser();
  must(await supabase.from("shares").delete().eq("id", (await params).id).select("id"));
  return Response.json({ ok: true });
});
