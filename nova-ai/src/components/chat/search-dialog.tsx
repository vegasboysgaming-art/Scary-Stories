"use client";

import clsx from "clsx";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { goTo, useApp, useAppStore } from "@/store/app";

interface Result {
  id: string;
  title: string;
  updated_at: string;
  snippet: string;
}

export function SearchDialog() {
  const open = useApp((s) => s.searchOpen);
  const store = useAppStore();
  const close = () => store.getState().set({ searchOpen: false });
  return (
    <Dialog open={open} onClose={close} title="Search chats" className="mt-[12vh] mb-auto max-w-xl" bare>
      <SearchPanel onDone={close} />
    </Dialog>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-accent-soft text-ink">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

function SearchPanel({ onDone }: { onDone: () => void }) {
  const store = useAppStore();
  const recent = useApp((s) => s.conversations);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; results: Result[]; error?: string } | null>(null);
  const [index, setIndex] = useState(0);
  const q = query.trim();
  const searching = q.length >= 2;

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ results: Result[] }>(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then(({ results }) => {
          setFound({ query: q, results });
          setIndex(0);
        })
        .catch((error) => !controller.signal.aborted && setFound({ query: q, results: [], error: messageOf(error) }));
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const results: Result[] = searching
    ? (found?.results ?? [])
    : [...recent].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, 8).map((c) => ({ ...c, snippet: "" }));
  const pending = searching && found?.query !== q;

  const open = (id: string) => {
    goTo(`/chat/${id}`);
    store.getState().set({ drawerOpen: false });
    onDone();
  };

  return (
    <div className="flex max-h-[min(70dvh,560px)] flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={18} className="shrink-0 text-ink-3" />
        <input
          autoFocus
          type="search"
          aria-label="Search your chats"
          placeholder="Search titles and messages"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              if (results.length) setIndex((i) => (i + step + results.length) % results.length);
            }
            if (e.key === "Enter" && results[index]) open(results[index].id);
          }}
          className="h-13 w-full bg-transparent text-base outline-none placeholder:text-ink-3 focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      <div className="overflow-y-auto p-2" aria-busy={pending}>
        {!searching && results.length > 0 && <p className="px-3 pt-1 pb-1.5 text-[13px] text-ink-3">Recent</p>}
        {results.map((r, i) => (
          <a
            key={r.id}
            href={`/chat/${r.id}`}
            onMouseMove={() => setIndex(i)}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey) return;
              e.preventDefault();
              open(r.id);
            }}
            className={clsx("block rounded-lg px-3 py-2", i === index && "bg-panel")}
          >
            <span className="flex items-baseline justify-between gap-4">
              <span className="truncate font-medium">
                <Highlight text={r.title} query={q} />
              </span>
              <time dateTime={r.updated_at} className="shrink-0 text-[13px] text-ink-3">
                {new Date(r.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </time>
            </span>
            {r.snippet && (
              <span className="mt-0.5 line-clamp-2 text-sm text-ink-2">
                <Highlight text={r.snippet} query={q} />
              </span>
            )}
          </a>
        ))}
        {!results.length && (
          <p className="px-3 py-8 text-center text-ink-3">
            {pending ? "Searching…" : (found?.error ?? (searching ? `Nothing matches “${q}”.` : "You have no chats yet."))}
          </p>
        )}
      </div>
    </div>
  );
}
