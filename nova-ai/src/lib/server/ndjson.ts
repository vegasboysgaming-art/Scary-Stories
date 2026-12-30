import "server-only";
import { after } from "next/server";
import type { StreamEvent } from "@/lib/types";
import { logError } from "./http";

/** Streams events to the browser, one JSON object per line, and stops the work when the person leaves or presses Stop. */
export function streamEvents(
  request: Request,
  source: string,
  userId: string,
  work: (signal: AbortSignal, send: (event: StreamEvent) => void) => Promise<void>,
) {
  const abort = new AbortController();
  if (request.signal.aborted) abort.abort();
  request.signal.addEventListener("abort", () => abort.abort());

  const encoder = new TextEncoder();
  let finished!: () => void;
  const done = new Promise<void>((resolve) => (finished = resolve));
  // Keeps a serverless function alive long enough to save work that was cut short.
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
        await work(abort.signal, send);
      } catch (error) {
        await logError(source, error, { userId });
        send({ type: "error", message: "This was interrupted by an unexpected problem. Please try again." });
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
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" },
  });
}
