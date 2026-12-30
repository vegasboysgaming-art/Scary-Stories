"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp, useAppStore } from "@/store/app";
import { api, messageOf, newId } from "./api";
import { createClient } from "./supabase/client";
import type { Creation, CreationKind, PlanStatus } from "./types";

export const mediaUrl = (id: string) => `/api/media/${id}`;
export const downloadUrl = (id: string) => `/api/media/${id}?download`;
export const isBusy = (c: Creation) => c.status === "queued" || c.status === "running";

const MAX_BYTES = 200 * 1024 * 1024;

function measureFile(file: File): Promise<{ duration?: number; width?: number; height?: number }> {
  if (!/^(video|audio)\//.test(file.type)) return Promise.resolve({});
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
    const url = URL.createObjectURL(file);
    const finish = (value: { duration?: number; width?: number; height?: number }) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish({}), 5000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      clearTimeout(timer);
      const v = el as HTMLVideoElement;
      finish({ duration: Number.isFinite(el.duration) ? el.duration : undefined, ...(v.videoWidth ? { width: v.videoWidth, height: v.videoHeight } : {}) });
    };
    el.onerror = () => {
      clearTimeout(timer);
      finish({});
    };
    el.src = url;
  });
}

/** Puts a file straight into the person's private storage, then has the server check and list it. */
export async function uploadCreation(file: File, userId: string): Promise<Creation> {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is over 200 MB. Try a smaller file.`);
  const id = newId();
  const measured = await measureFile(file);
  const { error } = await createClient().storage.from("creations").upload(`${userId}/${id}`, file, { contentType: file.type || "application/octet-stream" });
  if (error) throw new Error(/policy|exceeded/i.test(error.message) ? `${file.name} didn't fit. Your storage may be full.` : `${file.name} didn't upload. Check the file type and your connection.`);
  const { creation } = await api<{ creation: Creation }>("/api/creations/upload", {
    method: "POST",
    body: { id, name: file.name.slice(0, 200) || "Upload", audio: file.type.startsWith("audio/"), ...measured },
  });
  return creation;
}

interface Filter {
  kind?: CreationKind[];
  tool?: string;
  folder?: string | null;
  q?: string;
}

/** A page of the library that keeps unfinished work moving and up to date. */
export function useCreations(filter: Filter) {
  const store = useAppStore();
  const [items, setItems] = useState<Creation[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (filter.kind?.length) p.set("kind", filter.kind.join(","));
    if (filter.tool) p.set("tool", filter.tool);
    if (filter.folder) p.set("folder", filter.folder);
    if (filter.q?.trim()) p.set("q", filter.q.trim());
    return p.toString();
  }, [filter.kind?.join(","), filter.tool, filter.folder, filter.q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        api<{ creations: Creation[]; more: boolean }>(`/api/creations?${query}`, { signal: controller.signal }).then(
          (r) => {
            setItems(r.creations);
            setMore(r.more);
            setError("");
          },
          (e) => !controller.signal.aborted && (setItems((i) => i ?? []), setError(messageOf(e))),
        ),
      query.includes("q=") ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const add = useCallback((made: Creation[]) => setItems((list) => [...made, ...(list ?? [])]), []);
  const patch = useCallback((id: string, change: Partial<Creation>) => setItems((list) => list?.map((c) => (c.id === id ? { ...c, ...change } : c)) ?? null), []);
  const drop = useCallback((id: string) => setItems((list) => list?.filter((c) => c.id !== id) ?? null), []);
  const loadMore = useCallback(async () => {
    const last = items?.at(-1);
    if (!last) return;
    try {
      const page = await api<{ creations: Creation[]; more: boolean }>(`/api/creations?${query}&before=${encodeURIComponent(last.created_at)}`);
      setItems((list) => [...(list ?? []), ...page.creations.filter((c) => !list?.some((x) => x.id === c.id))]);
      setMore(page.more);
    } catch (e) {
      store.getState().fail(e);
    }
  }, [items, query, store]);

  const busy = (items ?? []).filter(isBusy).map((c) => c.id).slice(0, 40).join(",");
  useEffect(() => {
    if (!busy) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const { creations } = await api<{ creations: Creation[] }>(`/api/creations?ids=${busy}`);
        if (stopped) return;
        const now = new Map(creations.map((c) => [c.id, c]));
        setItems((list) => list?.map((c) => now.get(c.id) ?? c) ?? null);
        if (creations.some((c) => !isBusy(c))) void store.getState().refreshPlan();
      } catch {
        // A dropped connection only delays the next look.
      }
      if (!stopped) timer = setTimeout(poll, 2500);
    };
    timer = setTimeout(poll, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [busy, store]);

  return { items, more, error, add, patch, drop, loadMore };
}

/** Sends a generation and hands back the new, unfinished creations. */
export function useGenerate() {
  const store = useAppStore();
  const [busy, setBusy] = useState(false);
  const generate = useCallback(
    async (body: Record<string, unknown>, path = "/api/generate"): Promise<Creation[] | null> => {
      setBusy(true);
      try {
        const r = await api<{ creations: Creation[]; plan?: PlanStatus }>(path, { method: "POST", body });
        if (r.plan) store.getState().set({ plan: r.plan });
        return r.creations;
      } catch (error) {
        store.getState().fail(error);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [store],
  );
  return { generate, busy };
}

export function useUpload() {
  const store = useAppStore();
  const userId = useApp((s) => s.profile.id);
  const allowed = useApp((s) => s.features.uploads);
  const [busy, setBusy] = useState(0);
  const upload = useCallback(
    async (files: File[]): Promise<Creation[]> => {
      if (!allowed) {
        store.getState().toast("File uploads are turned off.", "error");
        return [];
      }
      setBusy((n) => n + files.length);
      const done = await Promise.all(
        files.map((f) =>
          uploadCreation(f, userId).catch((e) => {
            store.getState().fail(e);
            return null;
          }),
        ),
      );
      setBusy((n) => n - files.length);
      void store.getState().refreshPlan();
      return done.filter((c) => c !== null);
    },
    [allowed, store, userId],
  );
  return { upload, busy: busy > 0 };
}

/** A value that is saved a moment after it stops changing. Returns whether everything is saved. */
export function useAutosave<T>(value: T, save: (value: T) => Promise<unknown>, enabled = true) {
  const [state, setState] = useState<"saved" | "saving" | "error">("saved");
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  const saved = useRef(value);
  useEffect(() => {
    if (!enabled || saved.current === value) return;
    setState("saving"); // eslint-disable-line react-hooks/set-state-in-effect
    const timer = setTimeout(() => latest.current(value).then(() => ((saved.current = value), setState("saved")), () => setState("error")), 900);
    return () => clearTimeout(timer);
  }, [value, enabled]);
  return state;
}

/** Loads one creation once, for links such as ?from=. */
export function useCreation(id: string | undefined, set: (c: Creation) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (!id || done.current) return;
    done.current = true;
    api<{ creation: Creation }>(`/api/creations/${id}`).then((r) => set(r.creation), () => {});
  }, [id, set]);
}
