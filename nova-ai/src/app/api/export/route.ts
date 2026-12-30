import { requireUser } from "@/lib/server/auth";
import { must, rateLimit, route } from "@/lib/server/http";

/** Everything the user has stored here, as one JSON file. */
export const GET = route("export", async () => {
  const { supabase, user, profile } = await requireUser();
  await rateLimit(`export:${user.id}`, 3600, 5, "You can export your data five times an hour.");
  const all = async (table: string, columns: string, order: string) => {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const page = must(await supabase.from(table).select(columns).order(order).order("id").range(from, from + 999));
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  };
  const [conversations, messages, memories, files, creations] = await Promise.all([
    all("conversations", "id, title, pinned, created_at, updated_at", "created_at"),
    all("messages", "id, conversation_id, parent_id, role, content, thinking, attachments, sources, model_name, status, created_at", "created_at"),
    all("memories", "id, content, status, created_at", "created_at"),
    all("attachments", "id, name, mime, size, created_at", "created_at"),
    all("creations", "id, kind, tool, title, prompt, model_name, params, content, mime, bytes, created_at", "created_at"),
  ]);
  const { role: _role, status: _status, ...own } = profile;
  return new Response(JSON.stringify({ exported_at: new Date(), profile: own, conversations, messages, memories, files, creations }, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
