import { after } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { ChatInput, prepareChat, runChat } from "@/lib/server/chat";
import { logError, readJson, route } from "@/lib/server/http";
import type { StreamEvent } from "@/lib/types";

export const maxDuration = 300;

export const POST = route("chat", async (request) => {
  const { supabase, profile } = await requireUser();
  const input = await readJson(request, ChatInput);
  const chat = await prepareChat(supabase, profile, input);

  // Stops the model when the person presses Stop, closes the tab, or loses connection.
  const abort = new AbortController();
  if (request.signal.aborted) abort.abort();
  request.signal.addEventListener("abort", () => abort.abort());

  const encoder = new TextEncoder();
  let finished!: () => void;
  const done = new Promise<void>((resolve) => (finished = resolve));
  // Keeps a serverless function alive long enough to save a reply that was cut short.
  after(() => done);

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: StreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false;
        }
      };
      const heartbeat = setInterval(() => send({ type: "ping" }), 10_000);
      try {
        await runChat(chat, abort.signal, send);
      } catch (error) {
        await logError("chat", error, { userId: profile.id });
        send({ type: "error", message: "The reply was interrupted by an unexpected problem. Please try again." });
      } finally {
        clearInterval(heartbeat);
        if (open) {
          open = false;
          try {
            controller.close();
          } catch {
            // Already closed by the browser going away.
          }
        }
        finished();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
