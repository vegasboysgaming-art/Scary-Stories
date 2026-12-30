import { requireUser } from "@/lib/server/auth";
import { readJson, route } from "@/lib/server/http";
import { streamEvents } from "@/lib/server/ndjson";
import { prepareWrite, runWrite, WriteInput } from "@/lib/server/write";

export const maxDuration = 300;

export const POST = route("write", async (request) => {
  const { supabase, profile } = await requireUser();
  const input = await readJson(request, WriteInput);
  const job = await prepareWrite(supabase, profile, input);
  return streamEvents(request, `write:${input.tool}`, profile.id, (signal, send) => runWrite(job, signal, send));
});
