import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Conversation } from "@/lib/types";
import { must } from "./http";

const PAGE = 60;

export async function listConversations(supabase: SupabaseClient, before: string | null = null) {
  const columns = "id, title, pinned, updated_at";
  let recent = supabase
    .from("conversations")
    .select(columns)
    .eq("pinned", false)
    .order("updated_at", { ascending: false })
    .limit(PAGE + 1);
  if (before) recent = recent.lt("updated_at", before);
  const [rows, pinned] = await Promise.all([
    recent.then((r) => must(r) as Conversation[]),
    before
      ? []
      : supabase
          .from("conversations")
          .select(columns)
          .eq("pinned", true)
          .order("updated_at", { ascending: false })
          .then((r) => must(r) as Conversation[]),
  ]);
  return { conversations: [...pinned, ...rows.slice(0, PAGE)], more: rows.length > PAGE };
}
