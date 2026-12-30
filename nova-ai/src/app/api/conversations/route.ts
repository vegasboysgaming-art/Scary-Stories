import { requireUser } from "@/lib/server/auth";
import { deleteAttachments } from "@/lib/server/cleanup";
import { listConversations } from "@/lib/server/conversations";
import { must, route } from "@/lib/server/http";

export const GET = route("conversations", async (request) => {
  const { supabase } = await requireUser();
  const before = new URL(request.url).searchParams.get("before");
  return Response.json(await listConversations(supabase, before && !Number.isNaN(Date.parse(before)) ? before : null));
});

export const DELETE = route("conversations", async () => {
  const { supabase, user } = await requireUser();
  must(await supabase.from("conversations").delete().eq("user_id", user.id).select("id"));
  await deleteAttachments(user.id);
  return Response.json({ ok: true });
});
