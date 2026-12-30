import { randomBytes } from "node:crypto";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import { getSettings } from "@/lib/server/settings";
import { pathTo } from "@/lib/tree";
import type { Message } from "@/lib/types";

export const GET = route("shares", async (request) => {
  const { supabase } = await requireUser();
  const conversationId = new URL(request.url).searchParams.get("conversation");
  let query = supabase.from("shares").select("id, title, conversation_id, created_at").order("created_at", { ascending: false });
  if (conversationId) query = query.eq("conversation_id", z.uuid().parse(conversationId));
  return Response.json({ shares: must(await query) });
});

/** Publishes a frozen copy of the visible branch. Calling again updates the copy and keeps the link. */
export const POST = route("shares", async (request) => {
  const { supabase, user } = await requireUser();
  const { conversationId } = await readJson(request, z.object({ conversationId: z.uuid() }));
  if (!(await getSettings()).sharing_enabled) throw new ApiError(403, "Sharing is turned off.");

  const { data: conversation } = await supabase
    .from("conversations")
    .select("title, current_leaf_id")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conversation) throw new ApiError(404, "This conversation no longer exists.");
  const all = must(
    await supabase
      .from("messages")
      .select("id, parent_id, role, content, attachments, sources, model_name, status, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at"),
  ) as Message[];
  // Only what the reader needs: no file contents, private reasoning, memories or ids.
  const snapshot = pathTo(all, conversation.current_leaf_id)
    .filter((m) => m.content.trim() || m.attachments.length)
    .map((m) => ({
      role: m.role,
      content: m.content,
      sources: m.sources,
      model: m.model_name,
      files: m.attachments.map((a) => a.name),
    }));
  if (!snapshot.length) throw new ApiError(400, "There's nothing to share yet.");

  const { data: existing } = await supabase.from("shares").select("id").eq("conversation_id", conversationId).maybeSingle();
  const id = existing?.id ?? randomBytes(18).toString("base64url");
  const share = must(
    await adminClient()
      .from("shares")
      .upsert({
        id,
        conversation_id: conversationId,
        user_id: user.id,
        title: conversation.title,
        snapshot,
        created_at: new Date().toISOString(),
      })
      .select("id, title, conversation_id, created_at")
      .single(),
  );
  return Response.json({ share });
});
