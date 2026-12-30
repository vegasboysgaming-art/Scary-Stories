"use client";

import clsx from "clsx";
import { ArrowUp, Download, FilePlus, Play, Plus, Square, Terminal, Trash2, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { Button, ConfirmDialog, Dialog, Field, IconButton, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useAutosave, useCreations } from "@/lib/creations";
import { fullDate } from "@/lib/format";
import { bundle, filesIn, resolvePath, wordsIn, type Files } from "@/lib/project";
import type { Creation } from "@/lib/types";
import { useWriter } from "@/lib/write";
import { goTo, useAppStore } from "@/store/app";
import { Empty, Page } from "./controls";

const CodeEditor = dynamic(() => import("./code-editor"), { ssr: false, loading: () => <Loading label="Opening the editor" /> });
interface Turn { role: "user" | "assistant"; text: string }
interface Project { files: Files; turns: Turn[]; kind: "web" | "roblox" }

const STARTS: { kind: Project["kind"]; name: string; about: string; files: Files }[] = [
  { kind: "web", name: "Website or app", about: "HTML, CSS and JavaScript, with a live preview", files: { "index.html": `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width">\n    <title>New project</title>\n    <link rel="stylesheet" href="style.css">\n  </head>\n  <body>\n    <h1>Hello</h1>\n    <script src="app.js" defer></script>\n  </body>\n</html>\n`, "style.css": "body {\n  font-family: system-ui, sans-serif;\n  margin: 3rem;\n}\n", "app.js": "" } },
  { kind: "roblox", name: "Roblox game", about: "Luau scripts laid out for Roblox Studio", files: { "src/server/main.server.luau": "--!strict\nprint(\"Server started\")\n", "src/client/main.client.luau": "--!strict\n", "src/shared/config.luau": "--!strict\nreturn {}\n" } },
  { kind: "web", name: "Empty project", about: "Any language. Upload files or start typing", files: { "main.txt": "" } },
];

export function CodePage({ id }: { id: string | null }) {
  const store = useAppStore();
  const [project, setProject] = useState<Creation | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (id) api<{ creation: Creation }>(`/api/creations/${id}`).then((r) => setProject(r.creation), () => setGone(true));
  }, [id]);
  const { items } = useCreations({ kind: ["code"] });
  const create = async (s: (typeof STARTS)[number]) => {
    try {
      const { creation } = await api<{ creation: Creation }>("/api/creations", { method: "POST", body: { kind: "code", title: s.name === "Empty project" ? "New project" : `New ${s.name.toLowerCase()}`, content: { files: s.files, turns: [], kind: s.kind } } });
      goTo(`/code/${creation.id}`);
    } catch (e) {
      store.getState().fail(e);
    }
  };
  if (gone) return <Page title="Coding"><Empty title="This project doesn’t exist"><Button className="mt-4" onClick={() => goTo("/code")}>See your projects</Button></Empty></Page>;
  if (id) return project ? <Workspace project={project} /> : <Loading label="Opening your project" />;
  return (
    <Page title="Coding" intro="Describe what you want. NOVA writes the files, you see them run, and everything stays editable.">
      <div className="grid gap-3 sm:grid-cols-3">
        {STARTS.map((s) => <button key={s.name} type="button" onClick={() => create(s)} className="rounded-2xl border border-line bg-raised flex flex-col p-5 text-left transition-colors hover:border-accent"><Plus size={18} className="mb-6 text-accent" /><span className="font-display block text-lg font-semibold">{s.name}</span><span className="text-[15px] text-ink-2">{s.about}</span></button>)}
      </div>
      {items && items.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display mb-3 text-lg font-semibold">Your projects</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">{items.map((c) => <li key={c.id}><button type="button" onClick={() => goTo(`/code/${c.id}`)} className="flex w-full justify-between gap-4 px-4 py-3 text-left hover:bg-ink/4"><span className="truncate font-medium">{c.title}</span><span className="shrink-0 text-sm text-ink-3">{fullDate(c.updated_at)}</span></button></li>)}</ul>
        </section>
      )}
    </Page>
  );
}

function Workspace({ project }: { project: Creation }) {
  const store = useAppStore();
  const [title, setTitle] = useState(project.title);
  const [p, setP] = useState(project.content as Project);
  const names = Object.keys(p.files).sort();
  const [open, setOpen] = useState(names.includes("index.html") ? "index.html" : names[0]);
  const file = open in p.files ? open : names[0];
  const [view, setView] = useState<"chat" | "code" | "preview">("chat");
  const [ask, setAsk] = useState("");
  const { write, stop, text, busy } = useWriter();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const web = "index.html" in p.files;
  const saving = useAutosave(useMemo(() => ({ title, p }), [title, p]), (v) => api(`/api/creations/${project.id}`, { method: "PATCH", body: { title: v.title.trim() || "Untitled project", content: v.p } }).catch((e) => { store.getState().fail(e); throw e; }));
  useEffect(() => void end.current?.scrollIntoView({ block: "end" }), [text, p.turns.length]);
  const send = async (words: string) => {
    if (!words.trim() || busy) return;
    const turns: Turn[] = [...p.turns, { role: "user", text: words.trim() }];
    setP((x) => ({ ...x, turns }));
    setAsk("");
    const context = Object.entries(p.files).map(([path, body]) => `<file path=${JSON.stringify(path)}>\n${body}\n</file>`).join("\n");
    const r = await write({ tool: "code", mode: p.kind, context, messages: turns.slice(-20).map((t) => ({ role: t.role, text: t.text.slice(0, 100_000) })) });
    if (!r?.text) {
      setP((x) => ({ ...x, turns: x.turns.slice(0, -1) }));
      return setAsk(words);
    }
    const made = r.status === "stopped" ? {} : filesIn(r.text);
    setP((x) => ({ ...x, files: { ...x.files, ...made }, turns: [...turns, { role: "assistant", text: wordsIn(r.text) || "Done." }] }));
    const first = Object.keys(made)[0];
    if (first) setOpen(made["index.html"] ? "index.html" : first);
    if (first && web && matchMedia("(max-width: 1023px)").matches) setView("preview");
  };
  const download = async () => {
    const { zipSync, strToU8 } = await import("fflate");
    const zip = zipSync(Object.fromEntries(Object.entries(p.files).map(([k, v]) => [k, strToU8(v)])));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }));
    a.download = `${title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "project"}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const upload = async (list: File[]) => {
    const read = await Promise.all(list.filter((f) => f.size < 1_000_000).map(async (f) => [f.webkitRelativePath || f.name, await f.text()] as const));
    const good = read.filter(([, t]) => !t.includes("\0"));
    if (good.length < list.length) store.getState().toast("Only text files under 1 MB can be added.", "error");
    setP((x) => ({ ...x, files: { ...x.files, ...Object.fromEntries(good) } }));
  };
  const live = text ? wordsIn(text) : "";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <Button variant="ghost" size="sm" onClick={() => goTo("/code")}>Projects</Button>
        <input aria-label="Project name" className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 font-medium hover:bg-ink/5" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <span role="status" className="text-sm text-ink-3">{saving === "saved" ? "Saved" : saving === "saving" ? "Saving…" : "Not saved"}</span>
        <Button variant="secondary" size="sm" onClick={download}><Download size={15} /> Download</Button>
      </header>
      <div className="flex border-b border-line lg:hidden" role="tablist" aria-label="View">{(["chat", "code", ...(web ? ["preview"] : [])] as (typeof view)[]).map((v) => <button key={v} type="button" role="tab" aria-selected={v === view} onClick={() => setView(v)} className={clsx("h-10 flex-1 border-b-2 capitalize", v === view ? "border-accent font-medium" : "border-transparent text-ink-2")}>{v}</button>)}</div>
      <div className={clsx("grid min-h-0 flex-1", web ? "lg:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]" : "lg:grid-cols-[400px_minmax(0,1fr)]")}>
        <section aria-label="Conversation" className={clsx("flex min-h-0 flex-col border-r border-line", view !== "chat" && "max-lg:hidden")}>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {!p.turns.length && !busy && <p className="text-ink-2">{p.kind === "roblox" ? "Describe your game, or one system in it: a round timer, a shop, saving coins. These scripts can’t run here, so NOVA tells you what to test in Studio." : "Say what to build or fix. You can also paste an error."}</p>}
            {p.turns.map((t, i) => t.role === "user" ? <p key={i} className="ml-8 rounded-2xl bg-panel px-3.5 py-2.5 whitespace-pre-wrap">{t.text}</p> : <div key={i} className="text-[15px]"><Markdown text={t.text} /></div>)}
            {busy && <div className="text-[15px]">{live ? <Markdown text={live} /> : <p className="shimmer">Thinking</p>}</div>}
            <div ref={end} />
          </div>
          <form className="m-3 rounded-2xl border border-line-strong bg-raised p-2 focus-within:border-accent" onSubmit={(e) => { e.preventDefault(); void send(ask); }}>
            <textarea aria-label="What to build or change" rows={3} className="w-full resize-none bg-transparent px-1.5 py-1 outline-none focus-visible:outline-none" placeholder="Add a dark mode switch" value={ask} maxLength={50_000} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(ask); } }} />
            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" disabled={busy || !file} onClick={() => send(`Explain what ${file} does.`)}>Explain this file</Button>
              {busy ? <IconButton label="Stop" onClick={stop}><Square size={15} fill="currentColor" /></IconButton> : <button type="submit" aria-label="Send" disabled={!ask.trim()} className="nova grid size-9 place-items-center rounded-xl disabled:opacity-40"><ArrowUp size={17} /></button>}
            </div>
          </form>
        </section>
        <section aria-label="Files" className={clsx("flex min-h-0 flex-col border-r border-line", view !== "code" && "max-lg:hidden")}>
          <div className="flex items-center gap-1 border-b border-line px-2">
            <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto" role="tablist" aria-label="Open file">{names.map((n) => <button key={n} type="button" role="tab" aria-selected={n === file} onClick={() => setOpen(n)} className={clsx("h-10 shrink-0 border-b-2 px-2.5 font-mono text-[13px]", n === file ? "border-accent" : "border-transparent text-ink-2 hover:text-ink")}>{n}</button>)}</div>
            <IconButton label="New file" onClick={() => (setName(""), setAdding(true))}><FilePlus size={16} /></IconButton>
            <IconButton label="Upload files" onClick={() => picker.current?.click()}><Upload size={16} /></IconButton>
            <IconButton label={`Delete ${file}`} disabled={names.length < 2} onClick={() => setDeleting(file)}><Trash2 size={16} /></IconButton>
            <input ref={picker} type="file" hidden multiple onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </div>
          <div className="min-h-0 flex-1 overflow-auto"><CodeEditor key={file} path={file} value={p.files[file]} onChange={(v) => setP((x) => ({ ...x, files: { ...x.files, [file]: v } }))} /></div>
        </section>
        {web && <Preview className={clsx(view !== "preview" && "max-lg:hidden")} files={p.files} onFix={(error) => { setView("chat"); void send(`The preview shows this error. Find the cause and fix it:\n${error}`); }} busy={busy} />}
      </div>
      <Dialog open={adding} onClose={() => setAdding(false)} title="New file">
        <form onSubmit={(e) => { e.preventDefault(); const path = resolvePath("", name.trim()); if (!path) return; if (path in p.files) return store.getState().toast("There’s already a file with that name.", "error"); setP((x) => ({ ...x, files: { ...x.files, [path]: "" } })); setOpen(path); setAdding(false); }}>
          <Field label="Name">{(f) => <input {...f} autoFocus required className="field font-mono" maxLength={120} placeholder={p.kind === "roblox" ? "src/server/shop.server.luau" : "about.html"} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Button type="submit" className="mt-4 w-full">Create</Button>
        </form>
      </Dialog>
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} title={`Delete ${deleting}?`} action="Delete" body={<p>The file is removed from this project.</p>} onConfirm={() => setP((x) => ({ ...x, files: Object.fromEntries(Object.entries(x.files).filter(([k]) => k !== deleting)) }))} />
    </div>
  );
}

function Preview({ files, className, onFix, busy }: { files: Files; className?: string; onFix: (error: string) => void; busy: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [run, setRun] = useState(0);
  const [log, setLog] = useState<{ level: string; text: string }[]>([]);
  const [shown, setShown] = useState(false);
  const latest = useRef(files);
  const restart = useCallback(() => { setLog([]); setRun((r) => r + 1); }, []);
  useEffect(() => {
    latest.current = files;
    const timer = setTimeout(restart, 700);
    return () => clearTimeout(timer);
  }, [files, restart]);
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data?.nova === "ready") frame.current?.contentWindow?.postMessage({ html: bundle(latest.current) }, "*");
      else if (e.data?.nova === "log") setLog((l) => [...l.slice(-199), { level: String(e.data.level), text: String(e.data.text) }]);
    };
    addEventListener("message", hear);
    return () => removeEventListener("message", hear);
  }, []);
  const error = log.find((l) => l.level === "error");
  return (
    <section aria-label="Preview" className={clsx("flex min-h-0 flex-col", className)}>
      <div className="flex h-10 items-center justify-between border-b border-line px-2">
        <span className="px-1 text-sm text-ink-2">Preview</span>
        <span className="flex">
          {error && <Button variant="ghost" size="sm" disabled={busy} onClick={() => onFix(error.text)}>Fix the error</Button>}
          <IconButton label="Console" active={shown} onClick={() => setShown(!shown)}><Terminal size={16} /></IconButton>
          <IconButton label="Run again" onClick={restart}><Play size={16} /></IconButton>
        </span>
      </div>
      {run > 0 ? <iframe key={run} ref={frame} src="/sandbox" sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" title="Preview" className="min-h-0 w-full flex-1 bg-white" /> : <div className="flex-1" />}
      {shown && <ul className="h-40 overflow-y-auto border-t border-line bg-code p-2 font-mono text-[13px]">{log.length ? log.map((l, i) => <li key={i} className={clsx("whitespace-pre-wrap", l.level === "error" ? "text-ember" : l.level === "warn" ? "text-ink" : "text-ink-2")}>{l.text}</li>) : <li className="text-ink-3">Nothing logged yet.</li>}</ul>}
    </section>
  );
}
