import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { deleteAttachments } from "@/lib/server/cleanup";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import type { Memory, Message } from "@/lib/types";

type Params = { id: string };
const parseId = async (params: Promise<Params>) => {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw new ApiError(404, "This conversation doesn't exist.");
  return id.data;
};

export const GET = route<Params>("conversation", async (_request, { params }) => {
  const { supabase } = await requireUser();
  const id = await parseId(params);
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, title, pinned, updated_at, current_leaf_id, model_id")
    .eq("id", id)
    .maybeSingle();
  if (!conversation) throw new ApiError(404, "This conversation doesn't exist, or belongs to another account.");
  const messages: Message[] = [];
  // The API returns at most 1,000 rows at a time.
  for (let from = 0; ; from += 1000) {
    const page = must(
      await supabase
        .from("messages")
        .select("id, parent_id, role, content, thinking, attachments, sources, memory_ids, model_name, status, error, created_at")
        .eq("conversation_id", id)
        .order("created_at")
        .range(from, from + 999),
    ) as Message[];
    messages.push(...page);
    if (page.length < 1000) break;
  }
  const memoryIds = messages.flatMap((m) => m.memory_ids);
  const memories = memoryIds.length
    ? (must(
        await supabase.from("memories").select("id, content, status, created_at, updated_at").in("id", memoryIds),
      ) as Memory[])
    : [];
  return Response.json({ conversation, messages, memories });
});

const Patch = z
  .object({
    title: z.string().trim().min(1, "Give the chat a name.").max(200),
    pinned: z.boolean(),
    current_leaf_id: z.uuid(),
  })
  .partial();

export const PATCH = route<Params>("conversation", async (request, { params }) => {
  const { supabase } = await requireUser();
  const id = await parseId(params);
  const patch = await readJson(request, Patch);
  const rows = must(await supabase.from("conversations").update(patch).eq("id", id).select("id"));
  if (!rows.length) throw new ApiError(404, "This conversation no longer exists.");
  return Response.json({ ok: true });
});

export const DELETE = route<Params>("conversation", async (_request, { params }) => {
  const { supabase, user } = await requireUser();
  const id = await parseId(params);
  const rows = must(await supabase.from("messages").select("attachments").eq("conversation_id", id).neq("attachments", "[]"));
  const files = [...new Set(rows.flatMap((r) => (r.attachments as { id: string }[]).map((a) => a.id)))];
  must(await supabase.from("conversations").delete().eq("id", id).select("id"));
  if (files.length) await deleteAttachments(user.id, files);
  return Response.json({ ok: true });
});
