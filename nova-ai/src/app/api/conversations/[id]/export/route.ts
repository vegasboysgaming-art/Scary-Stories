import { z } from "zod";
import { brand } from "@/config/brand";
import { requireUser } from "@/lib/server/auth";
import { ApiError, must, route } from "@/lib/server/http";
import { pathTo } from "@/lib/tree";
import type { Message } from "@/lib/types";

/** The conversation as it's shown on screen, as Markdown or JSON. */
export const GET = route<{ id: string }>("export", async (request, { params }) => {
  const { supabase } = await requireUser();
  const id = z.uuid().safeParse((await params).id);
  const { data: chat } = id.success
    ? await supabase.from("conversations").select("id, title, created_at, current_leaf_id").eq("id", id.data).maybeSingle()
    : { data: null };
  if (!chat) throw new ApiError(404, "This chat no longer exists.");
  const all = must(
    await supabase.from("messages").select("id, parent_id, role, content, attachments, sources, model_name, created_at").eq("conversation_id", chat.id).order("created_at"),
  ) as Message[];
  const path = chat.current_leaf_id ? pathTo(all, chat.current_leaf_id) : all;
  const json = new URL(request.url).searchParams.get("format") === "json";
  const messages = path.map(({ role, content, attachments, sources, model_name, created_at }) => ({ role, content, attachments: attachments.map((a) => a.name), sources, model: model_name, created_at }));
  const text = json
    ? JSON.stringify({ title: chat.title, created_at: chat.created_at, messages }, null, 2)
    : [
        `# ${chat.title}`,
        ...messages.map((m) => {
          const files = m.attachments.length ? `\n\n_Files: ${m.attachments.join(", ")}_` : "";
          const sources = m.sources.length ? `\n\nSources:\n${m.sources.map((s) => `- [${s.title.replace(/[[\]]/g, "")}](${s.url})`).join("\n")}` : "";
          return `## ${m.role === "user" ? "You" : brand.assistant}\n\n${m.content}${files}${sources}`;
        }),
      ].join("\n\n");
  const name = chat.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60).toLowerCase() || "chat";
  return new Response(text, {
    headers: {
      "Content-Type": json ? "application/json" : "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.${json ? "json" : "md"}"`,
      "Cache-Control": "no-store",
    },
  });
});
