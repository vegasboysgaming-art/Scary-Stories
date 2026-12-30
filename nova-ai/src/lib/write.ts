"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/app";
import { ApiFailure, messageOf } from "./api";
import type { Source, StreamEvent } from "./types";

export interface WriteResult {
  text: string;
  sources: Source[];
  creationId?: string;
  credits?: number;
  note?: string;
  status: string;
}

/** Runs one of the writing tools and shows its words as they arrive. Resolves to null if it was refused. */
export function useWriter() {
  const store = useAppStore();
  const controller = useRef<AbortController | null>(null);
  const [text, setText] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [activity, setActivity] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => () => controller.current?.abort(), []);

  const write = useCallback(
    async (body: Record<string, unknown>): Promise<WriteResult | null> => {
      const abort = new AbortController();
      controller.current?.abort();
      controller.current = abort;
      setBusy(true);
      setText("");
      setSources([]);
      setActivity("Thinking");
      const result: WriteResult = { text: "", sources: [], status: "stopped" };
      let failed = "";
      try {
        const response = await fetch("/api/write", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal,
          body: JSON.stringify({ modelId: store.getState().modelId, ...body }),
        });
        if (!response.ok || !response.body) {
          const data = await response.json().catch(() => null);
          throw new ApiFailure(data?.error ?? "Something went wrong. Please try again.", response.status, data?.code, data?.detail);
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop()!;
          for (const line of lines.filter(Boolean)) {
            const event = JSON.parse(line) as StreamEvent;
            if (event.type === "text") {
              result.text += event.text;
              setActivity("");
            } else if (event.type === "sources") setSources((result.sources = event.sources));
            else if (event.type === "status") setActivity(event.status === "searching" ? `Searching${event.detail ? ` for “${event.detail}”` : " the web"}` : event.status === "summarizing" ? "Reading" : "Thinking");
            else if (event.type === "error") failed = event.message;
            else if (event.type === "done") {
              if (event.plan) store.getState().set({ plan: event.plan });
              Object.assign(result, { status: event.status, note: event.note, creationId: event.creationId, credits: event.credits });
            }
          }
          setText(result.text);
        }
        if (failed) throw new Error(failed);
        if (result.note) store.getState().toast(result.note);
        return result;
      } catch (error) {
        if (abort.signal.aborted) return result.text ? result : null;
        if (error instanceof TypeError) store.getState().toast("The connection dropped. Try again.", "error");
        else store.getState().fail(error instanceof ApiFailure ? error : new Error(messageOf(error)));
        return null;
      } finally {
        if (controller.current === abort) {
          setBusy(false);
          setActivity("");
        }
      }
    },
    [store],
  );
  return { write, stop: useCallback(() => controller.current?.abort(), []), text, sources, activity, busy, setText };
}
