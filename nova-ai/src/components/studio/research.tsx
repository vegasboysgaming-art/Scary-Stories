"use client";

import { ExternalLink, FileText, Paperclip, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { Button, Field, IconButton } from "@/components/ui";
import { api } from "@/lib/api";
import { copyText } from "@/lib/copy";
import { useCreation, useCreations } from "@/lib/creations";
import type { AttachmentRef, Creation, Source } from "@/lib/types";
import { uploadFile } from "@/lib/upload";
import { useWriter } from "@/lib/write";
import { goTo, useApp, useAppStore } from "@/store/app";
import { Card, Page } from "./controls";

const MODES = [
  { id: "report", label: "Report", hint: "Searches the web and writes up what it finds.", ask: "What do you want to know?" },
  { id: "compare", label: "Compare", hint: "Weighs options side by side and recommends one.", ask: "What should it compare, and for whom?" },
  { id: "fact_check", label: "Fact check", hint: "Gives each claim a verdict with evidence.", ask: "Paste the claims to check" },
  { id: "website", label: "Website", hint: "Reads one page and tells you what it says and what’s missing.", ask: "Anything in particular to look for?" },
  { id: "files", label: "My files", hint: "Answers from documents you attach.", ask: "What do you want to know from them?" },
] as const;
type Mode = (typeof MODES)[number]["id"];

/** Colours the sureness labels the researcher writes, so solid and shaky claims look different. */
const marked = (text: string) => text.replace(/\*\*(Verified|Likely|Uncertain)\*\*/g, (_, w) => `**${{ Verified: "✓", Likely: "≈", Uncertain: "?" }[w as "Verified"]} ${w}**`);

export function Research({ query }: { query: Record<string, string | undefined> }) {
  const store = useAppStore();
  const userId = useApp((s) => s.profile.id);
  const [mode, setMode] = useState<Mode>("report");
  const [question, setQuestion] = useState("");
  const [url, setUrl] = useState("");
  const [files, setFiles] = useState<AttachmentRef[]>([]);
  const [uploading, setUploading] = useState(0);
  const [shown, setShown] = useState<Creation | null>(null);
  const { write, stop, text, sources, activity, busy } = useWriter();
  const history = useCreations({ kind: ["research"] });
  const picker = useRef<HTMLInputElement>(null);
  useCreation(query.open, setShown);
  const { add } = history;
  const saved = shown?.content as { text: string; sources: Source[]; url: string | null; files: string[] } | undefined;
  const body = shown ? saved?.text : text;
  const links = shown ? (saved?.sources ?? []) : sources;
  const info = MODES.find((m) => m.id === mode)!;
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shown) top.current?.scrollIntoView({ block: "start" });
  }, [shown]);
  const run = async () => {
    setShown(null);
    const r = await write({ tool: "research", mode, url: mode === "website" ? url : undefined, attachmentIds: files.map((f) => f.id), messages: [{ role: "user", text: question.trim() || "Analyse this page." }] });
    if (r?.creationId) {
      const { creation } = await api<{ creation: Creation }>(`/api/creations/${r.creationId}`);
      add([creation]);
      setShown(creation);
    }
  };
  const attach = async (list: File[]) => {
    setUploading((n) => n + list.length);
    await Promise.all(list.map((f) => uploadFile(f, userId).then((ref) => setFiles((x) => [...x, ref].slice(0, 10)), (e) => store.getState().fail(e))));
    setUploading((n) => n - list.length);
  };
  return (
    <Page title="Research" intro="Every finding is marked Verified, Likely or Uncertain, with a link to where it came from.">
      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <div role="group" aria-label="Kind of research" className="mb-3 flex flex-wrap gap-1">
              {MODES.map((m) => <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)} className={`h-9 rounded-lg px-3 text-[15px] ${m.id === mode ? "bg-accent-soft font-medium" : "text-ink-2 hover:text-ink"}`}>{m.label}</button>)}
            </div>
            <p className="mb-3 text-sm text-ink-2">{info.hint}</p>
            {mode === "website" && <div className="mb-3"><Field label="Page address">{(p) => <input {...p} type="url" className="field" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field></div>}
            <textarea aria-label={info.ask} placeholder={info.ask} className="field min-h-28" maxLength={20_000} value={question} onChange={(e) => setQuestion(e.target.value)} />
            {files.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{files.map((f) => <li key={f.id} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1 text-sm"><FileText size={14} /> {f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y !== f))}><X size={13} /></button></li>)}</ul>}
            <div className="mt-3 flex items-center justify-between gap-3">
              <Button variant="ghost" size="sm" busy={uploading > 0} onClick={() => picker.current?.click()}><Paperclip size={15} /> {uploading ? "Uploading…" : "Attach files"}</Button>
              <input ref={picker} type="file" hidden multiple onChange={(e) => { void attach([...(e.target.files ?? [])]); e.target.value = ""; }} />
              {busy ? <Button variant="secondary" onClick={stop}>Stop</Button> : <Button disabled={uploading > 0 || (mode === "website" ? !url.trim() : mode === "files" ? !files.length || !question.trim() : !question.trim())} onClick={run}>Start research</Button>}
            </div>
          </Card>
          <div ref={top}>
            {busy && !text && <p role="status" className="shimmer">{activity || "Working"}</p>}
            {body && (
              <article className="rounded-2xl border border-line bg-raised p-5 sm:p-7">
                {shown && <p className="mb-4 text-sm text-ink-3">{shown.prompt.slice(0, 300)}</p>}
                <div className="prose-nova"><Markdown text={marked(body)} /></div>
                {links.length > 0 && (
                  <section className="mt-6 border-t border-line pt-4">
                    <h2 className="font-display mb-2 font-semibold">Sources</h2>
                    <ol className="space-y-1 text-sm">{links.map((s, i) => <li key={s.url} className="flex gap-2"><span className="text-ink-3 tabular-nums">{i + 1}</span><a href={s.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-accent hover:underline">{s.title || s.url} <ExternalLink size={11} className="inline" /></a></li>)}</ol>
                  </section>
                )}
                {!busy && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={async () => (await copyText(body)) && store.getState().toast("Copied.")}>Copy</Button>
                    <Button size="sm" variant="secondary" onClick={async () => {
                      try {
                        const markdown = `${body}${links.length ? `\n\n## Sources\n\n${links.map((s, i) => `${i + 1}. [${s.title || s.url}](${s.url})`).join("\n")}` : ""}`;
                        const { creation } = await api<{ creation: Creation }>("/api/creations", { method: "POST", body: { kind: "document", title: shown?.title ?? "Research", content: { type: "doc", markdown } } });
                        goTo(`/documents/${creation.id}`);
                      } catch (e) {
                        store.getState().fail(e);
                      }
                    }}>Turn into a document</Button>
                  </div>
                )}
              </article>
            )}
          </div>
        </div>
        <aside>
          <h2 className="font-display mb-2 font-semibold">History</h2>
          {history.items && !history.items.length && <p className="text-sm text-ink-3">Finished research is kept here.</p>}
          <ul className="space-y-0.5">
            {history.items?.map((c) => (
              <li key={c.id} className="group flex items-center">
                <button type="button" aria-current={shown?.id === c.id || undefined} className={`min-w-0 flex-1 truncate rounded-lg px-2.5 py-1.5 text-left text-[15px] ${shown?.id === c.id ? "bg-accent-soft" : "hover:bg-ink/6"}`} onClick={() => api<{ creation: Creation }>(`/api/creations/${c.id}`).then((r) => setShown(r.creation), (e) => store.getState().fail(e))}>{c.title}</button>
                <IconButton label={`Delete ${c.title}`} className="!size-7 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" onClick={async () => { try { await api(`/api/creations/${c.id}`, { method: "DELETE" }); history.drop(c.id); if (shown?.id === c.id) setShown(null); } catch (e) { store.getState().fail(e); } }}><Trash2 size={14} /></IconButton>
              </li>
            ))}
          </ul>
          {history.more && <Button variant="ghost" size="sm" onClick={history.loadMore}>Show more</Button>}
        </aside>
      </div>
    </Page>
  );
}
