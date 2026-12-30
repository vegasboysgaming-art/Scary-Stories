import { requireUser } from "@/lib/server/auth";
import { ChatInput, prepareChat, runChat } from "@/lib/server/chat";
import { readJson, route } from "@/lib/server/http";
import { streamEvents } from "@/lib/server/ndjson";

export const maxDuration = 300;

export const POST = route("chat", async (request) => {
  const { supabase, profile } = await requireUser();
  const input = await readJson(request, ChatInput);
  const chat = await prepareChat(supabase, profile, input);
  return streamEvents(request, "chat", profile.id, (signal, send) => runChat(chat, signal, send));
});
