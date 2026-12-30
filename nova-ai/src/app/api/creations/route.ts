import { after } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/auth";
import { logError, must, rateLimit, readJson, route } from "@/lib/server/http";
import { advanceJob, CREATION_COLUMNS, dispatch } from "@/lib/server/media";
import type { Creation } from "@/lib/types";

export const maxDuration = 300;

const KIND = z.enum(["image", "video", "audio", "music", "document", "code", "research", "edit", "story"]);
const Query = z.object({
  ids: z.string().max(2000).transform((s) => s.split(",")).pipe(z.array(z.uuid()).max(40)).optional(),
  kind: z.string().max(100).transform((s) => s.split(",")).pipe(z.array(KIND)).optional(),
  tool: z.string().max(40).optional(),
  folder: z.uuid().optional(),
  q: z.string().trim().max(200).optional(),
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(40),
});

/** The person's library. Asking for ids also moves their unfinished generations along. */
export const GET = route("creations", async (request) => {
  const { supabase, user } = await requireUser();
  const query = Query.parse(Object.fromEntries(new URL(request.url).searchParams));
  const find = () => {
    let rows = supabase.from("creations").select(CREATION_COLUMNS).eq("user_id", user.id);
    if (query.ids) rows = rows.in("id", query.ids);
    // A film's scenes, voices and other pieces live with the film. Only the finished film is in the library.
    else rows = rows.or("part.is.null,part.eq.final");
    if (query.kind) rows = rows.in("kind", query.kind);
    if (query.tool) rows = rows.eq("tool", query.tool);
    if (query.folder) rows = rows.eq("folder_id", query.folder);
    // Commas, brackets and quotes have a meaning in this filter, and % and _ in the match itself.
    const words = query.q?.replace(/[,()"\\%_*]/g, " ").trim();
    if (words) rows = rows.or(`title.ilike."%${words}%",prompt.ilike."%${words}%"`);
    if (query.before) rows = rows.lt("created_at", query.before);
    return rows.order("created_at", { ascending: false }).order("id").limit(query.limit + 1);
  };
  let list = must(await find()) as unknown as Creation[];
  if (query.ids) {
    const running = list.filter((c) => c.status === "running");
    if (running.length) {
      await Promise.all(running.map((c) => advanceJob(c.id).catch((e) => logError("jobs", e, { userId: user.id }))));
      list = must(await find()) as unknown as Creation[];
    }
    // The server that accepted these may have stopped before sending them off.
    const stuck = list.filter((c) => c.status === "queued" && Date.now() - Date.parse(c.created_at) > 30_000);
    if (stuck.length || running.length) after(() => dispatch().catch((e) => logError("jobs", e)));
  }
  return Response.json({ creations: list.slice(0, query.limit), more: list.length > query.limit });
});

const Create = z.object({
  kind: z.enum(["document", "code", "research", "edit", "story"]),
  title: z.string().trim().max(200).default(""),
  prompt: z.string().max(10_000).default(""),
  content: z.record(z.string(), z.unknown()),
});

export const POST = route("creations", async (request) => {
  const { user } = await requireUser();
  const input = await readJson(request, Create);
  await rateLimit(`create:${user.id}`, 3600, 200, "You've made a lot of projects this hour. Try again later.");
  const [creation] = must(
    await adminClient().from("creations").insert({ ...input, tool: "write", user_id: user.id }).select(`${CREATION_COLUMNS}, content`),
  );
  return Response.json({ creation });
});
