"use client";

import { FileText, Paperclip, Presentation, Table2, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, buttonClass, Loading, Menu } from "@/components/ui";
import { api } from "@/lib/api";
import { useAutosave, useCreations } from "@/lib/creations";
import { fileName, saveBlob, slidesFrom, toDocx, toPptx } from "@/lib/export";
import { fullDate } from "@/lib/format";
import { columnName, isNumber, parseCsv, sheetFrom, toCsv, toXlsx, valueOf, type Sheet } from "@/lib/sheet";
import type { AttachmentRef, Creation } from "@/lib/types";
import { uploadFile } from "@/lib/upload";
import { useWriter } from "@/lib/write";
import { goTo, useApp, useAppStore } from "@/store/app";
import { Empty, Page } from "./controls";
import type { RichHandle } from "./rich-editor";

const RichEditor = dynamic(() => import("./rich-editor"), { ssr: false, loading: () => <Loading label="Opening the editor" /> });
type Content = { type: "doc" | "slides"; markdown: string } | { type: "sheet"; sheet: Sheet };
const NEW: { type: Content["type"]; name: string; about: string; icon: typeof FileText; content: Content }[] = [
  { type: "doc", name: "Document", about: "Letters, reports, essays. Exports to Word and PDF", icon: FileText, content: { type: "doc", markdown: "" } },
  { type: "slides", name: "Presentation", about: "Write an outline, export to PowerPoint", icon: Presentation, content: { type: "slides", markdown: "# Title\n" } },
  { type: "sheet", name: "Spreadsheet", about: "Tables with formulas. Exports to Excel", icon: Table2, content: { type: "sheet", sheet: Array.from({ length: 20 }, () => Array(8).fill("")) } },
];

export function DocumentsPage({ id }: { id: string | null }) {
  const store = useAppStore();
  const [doc, setDoc] = useState<Creation | null>(null);
  const [gone, setGone] = useState(false);
  const { items } = useCreations({ kind: ["document"] });
  useEffect(() => {
    if (id) api<{ creation: Creation }>(`/api/creations/${id}`).then((r) => setDoc(r.creation), () => setGone(true));
  }, [id]);
  if (gone) return <Page title="Documents"><Empty title="This document doesn’t exist"><Button className="mt-4" onClick={() => goTo("/documents")}>See your documents</Button></Empty></Page>;
  if (id) {
    if (!doc) return <Loading label="Opening your document" />;
    return (doc.content as Content).type === "sheet" ? <SheetEditor doc={doc} /> : <Writer doc={doc} />;
  }
  return (
    <Page title="Documents" intro="Start blank, or ask NOVA for a first draft. Attach a PDF, Word or Excel file to have it summarised.">
      <div className="grid gap-3 sm:grid-cols-3">
        {NEW.map(({ type, name, about, icon: Icon, content }) => (
          <button key={type} type="button" className="rounded-2xl border border-line bg-raised flex flex-col p-5 text-left transition-colors hover:border-accent" onClick={async () => {
            try {
              const { creation } = await api<{ creation: Creation }>("/api/creations", { method: "POST", body: { kind: "document", title: `Untitled ${name.toLowerCase()}`, content } });
              goTo(`/documents/${creation.id}`);
            } catch (e) {
              store.getState().fail(e);
            }
          }}><Icon size={20} className="mb-6 text-accent" /><span className="font-display block text-lg font-semibold">{name}</span><span className="text-[15px] text-ink-2">{about}</span></button>
        ))}
      </div>
      {items && items.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display mb-3 text-lg font-semibold">Your documents</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">{items.map((c) => <li key={c.id}><button type="button" onClick={() => goTo(`/documents/${c.id}`)} className="flex w-full justify-between gap-4 px-4 py-3 text-left hover:bg-ink/4"><span className="truncate font-medium">{c.title}</span><span className="shrink-0 text-sm text-ink-3">{fullDate(c.updated_at)}</span></button></li>)}</ul>
        </section>
      )}
    </Page>
  );
}

function useSaver(doc: Creation, title: string, content: Content) {
  const store = useAppStore();
  return useAutosave(useMemo(() => ({ title, content }), [title, content]), (v) => api(`/api/creations/${doc.id}`, { method: "PATCH", body: { title: v.title.trim() || "Untitled", content: v.content } }).catch((e) => { store.getState().fail(e); throw e; }));
}

function Bar({ title, setTitle, saving, items }: { title: string; setTitle: (t: string) => void; saving: string; items: { label: string; onSelect: () => void }[] }) {
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 print:hidden">
      <Button variant="ghost" size="sm" onClick={() => goTo("/documents")}>Documents</Button>
      <input aria-label="Title" className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 font-medium hover:bg-ink/5" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      <span role="status" className="text-sm text-ink-3">{saving === "saved" ? "Saved" : saving === "saving" ? "Saving…" : "Not saved"}</span>
      <Menu label="Export" trigger={(p) => <button {...p} type="button" className={buttonClass("primary", "sm")}>Export</button>} items={items} />
    </header>
  );
}

const QUICK = [["Summarise", "Summarise this in a short paragraph and a few key points."], ["Fix spelling and grammar", "Correct spelling, grammar and punctuation. Change nothing else."], ["Make it shorter", "Make this about half as long. Keep every important point."], ["Make it clearer", "Rewrite this so it is clear and easy to read. Keep the meaning."], ["Carry on writing", "Continue from where this stops, in the same voice. Return only the new text."]] as const;

/** Asks for writing, shows it, and lets the person decide where it goes. */
function Assistant({ context, sheet, onUse }: { context: () => { text: string; selected: boolean }; sheet?: boolean; onUse: (text: string, where: "replace" | "insert") => void }) {
  const store = useAppStore();
  const userId = useApp((s) => s.profile.id);
  const { write, stop, text, busy, activity, setText } = useWriter();
  const [ask, setAsk] = useState("");
  const [files, setFiles] = useState<AttachmentRef[]>([]);
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const run = async (words: string) => {
    const c = context();
    setSelected(c.selected);
    await write({ tool: "document", context: c.text, attachmentIds: files.map((f) => f.id), messages: [{ role: "user", text: sheet ? `${words}\n\nThis is a spreadsheet, given as CSV. Reply with only one Markdown table holding the whole new sheet. Use formulas such as =SUM(B2:B9) where a value follows from other cells.` : c.selected ? `${words}\n\n(The document given is the part the writer selected.)` : words }] });
  };
  return (
    <aside aria-label="Writing help" className="flex w-full flex-col gap-3 border-l border-line bg-raised p-4 max-lg:border-t max-lg:border-l-0 lg:w-80 print:hidden">
      <textarea aria-label="What should NOVA write or change?" className="field min-h-24" maxLength={20_000} placeholder={sheet ? "Make a monthly budget for a two-person household" : "Draft a one-page proposal for a school garden"} value={ask} onChange={(e) => setAsk(e.target.value)} />
      {files.length > 0 && <ul className="space-y-1">{files.map((f) => <li key={f.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((x) => x !== f))}><X size={13} /></button></li>)}</ul>}
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" busy={uploading} onClick={() => picker.current?.click()}><Paperclip size={14} /> {uploading ? "Adding…" : "File"}</Button>
        <input ref={picker} type="file" hidden multiple onChange={async (e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; setUploading(true); await Promise.all(list.map((f) => uploadFile(f, userId).then((r) => setFiles((l) => [...l, r].slice(0, 10)), (err) => store.getState().fail(err)))); setUploading(false); }} />
        {busy ? <Button variant="secondary" size="sm" className="flex-1" onClick={stop}>Stop</Button> : <Button size="sm" className="flex-1" disabled={!ask.trim() || uploading} onClick={() => run(ask)}>Write</Button>}
      </div>
      {!sheet && <div className="flex flex-wrap gap-1.5">{QUICK.map(([label, words]) => <button key={label} type="button" disabled={busy} onClick={() => run(files.length && label === "Summarise" ? "Summarise the attached files in a short paragraph and a few key points." : words)} className="h-8 rounded-full border border-line px-3 text-sm text-ink-2 hover:text-ink disabled:opacity-50">{label}</button>)}</div>}
      {busy && !text && <p role="status" className="shimmer text-sm">{activity || "Writing"}</p>}
      {text && (
        <>
          <div className="max-h-[45dvh] overflow-y-auto rounded-xl border border-line bg-bg p-3 text-sm whitespace-pre-wrap">{text}</div>
          {!busy && <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => (onUse(text, "replace"), setText(""))}>{sheet ? "Use this table" : selected ? "Replace selection" : "Replace everything"}</Button>
            {!sheet && <Button size="sm" variant="secondary" onClick={() => (onUse(text, "insert"), setText(""))}>Add at the cursor</Button>}
            <Button size="sm" variant="ghost" onClick={() => setText("")}>Discard</Button>
          </div>}
        </>
      )}
    </aside>
  );
}

function Writer({ doc }: { doc: Creation }) {
  const store = useAppStore();
  const start = doc.content as { type: "doc" | "slides"; markdown: string };
  const [title, setTitle] = useState(doc.title);
  const [content, setContent] = useState(start);
  const saving = useSaver(doc, title, content);
  const editor = useRef<RichHandle>(null);
  const slides = content.type === "slides";
  const attempt = (work: () => Promise<void>) => void work().catch(() => store.getState().toast("That file couldn’t be made. Try again.", "error"));
  const word = { label: "Word (.docx)", onSelect: () => attempt(async () => saveBlob(await toDocx(content.markdown, title), fileName(title, "docx"))) };
  const deck = { label: "PowerPoint (.pptx)", onSelect: () => attempt(async () => saveBlob(await toPptx(content.markdown, title), fileName(title, "pptx"))) };
  return (
    <div className="flex h-full min-h-0 flex-col print:block print:h-auto">
      <Bar title={title} setTitle={setTitle} saving={saving} items={[...(slides ? [deck, word] : [word, deck]), { label: "PDF (from the print window)", onSelect: () => window.print() }, { label: "Markdown", onSelect: () => saveBlob(new Blob([content.markdown], { type: "text/markdown" }), fileName(title, "md")) }]} />
      <div className="flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto print:block">
        <div className="min-w-0 flex-1 lg:overflow-y-auto">
          <RichEditor ref={editor} start={start.markdown} onChange={(markdown) => setContent((c) => (c.markdown === markdown ? c : { ...c, markdown }))} />
          {slides && <p className="mx-auto max-w-3xl px-6 pb-8 text-sm text-ink-3 print:hidden">{slidesFrom(content.markdown).length} slides. Each heading starts a new one, and lists become its points.</p>}
        </div>
        <Assistant context={() => editor.current?.context() ?? { text: content.markdown, selected: false }} onUse={(text, where) => editor.current?.use(text, where)} />
      </div>
    </div>
  );
}

const pad = (s: Sheet): Sheet => {
  const width = Math.max(8, ...s.map((r) => r.length));
  return Array.from({ length: Math.max(20, s.length + 3) }, (_, i) => Array.from({ length: width }, (_, j) => s[i]?.[j] ?? ""));
};
const trim = (s: Sheet): Sheet => {
  const rows = s.slice(0, s.findLastIndex((r) => r.some(Boolean)) + 1);
  const width = Math.max(1, ...rows.map((r) => r.findLastIndex(Boolean) + 1));
  return rows.map((r) => r.slice(0, width));
};

function SheetEditor({ doc }: { doc: Creation }) {
  const store = useAppStore();
  const [title, setTitle] = useState(doc.title);
  const [sheet, setSheet] = useState(() => pad((doc.content as { sheet: Sheet }).sheet));
  const [at, setAt] = useState<[number, number]>([0, 0]);
  const [editing, setEditing] = useState(false);
  const saving = useSaver(doc, title, useMemo(() => ({ type: "sheet", sheet: trim(sheet) }), [sheet]));
  const grid = useRef<HTMLTableElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const set = (r: number, c: number, v: string) => setSheet((s) => s.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  const move = (r: number, c: number) => {
    const to: [number, number] = [Math.max(0, Math.min(sheet.length - 1, r)), Math.max(0, Math.min(sheet[0].length - 1, c))];
    setAt(to);
    setEditing(false);
    grid.current?.querySelector<HTMLInputElement>(`[data-cell="${to[0]}-${to[1]}"]`)?.focus();
  };
  const [r, c] = at;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Bar title={title} setTitle={setTitle} saving={saving} items={[{ label: "Excel (.xlsx)", onSelect: () => void toXlsx(trim(sheet)).then((b) => saveBlob(b, fileName(title, "xlsx")), () => store.getState().toast("That file couldn’t be made. Try again.", "error")) }, { label: "CSV", onSelect: () => saveBlob(new Blob([toCsv(trim(sheet))], { type: "text/csv" }), fileName(title, "csv")) }]} />
      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
            <span className="w-12 text-center font-mono text-sm text-ink-2">{columnName(c)}{r + 1}</span>
            <input aria-label="Cell contents" className="field font-mono text-sm" value={sheet[r][c]} onChange={(e) => set(r, c, e.target.value)} />
            <Button variant="ghost" size="sm" onClick={() => setSheet((s) => [...s, ...Array.from({ length: 10 }, () => Array(s[0].length).fill(""))])}>Add rows</Button>
            <Button variant="ghost" size="sm" onClick={() => setSheet((s) => s.map((row) => [...row, ""]))}>Add column</Button>
            <Button variant="ghost" size="sm" onClick={() => picker.current?.click()}>Import</Button>
            <input ref={picker} type="file" hidden accept=".csv,.xlsx" onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const rows = /\.xlsx$/i.test(file.name) ? (await (await import("read-excel-file/browser")).readSheet(file)).map((row) => row.map((x) => (x === null ? "" : x instanceof Date ? x.toISOString().slice(0, 10) : String(x)))) : parseCsv(await file.text());
                setSheet(pad(rows.slice(0, 2000).map((row) => row.slice(0, 60))));
              } catch {
                store.getState().toast("That file couldn’t be read. Try saving it as CSV.", "error");
              }
            }} />
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <table ref={grid} className="border-collapse text-sm">
              <thead><tr><th className="sticky top-0 left-0 z-20 w-11 border border-line bg-panel" aria-label="Row" />{sheet[0].map((_, j) => <th key={j} className="sticky top-0 z-10 min-w-32 border border-line bg-panel py-1 font-medium text-ink-2">{columnName(j)}</th>)}</tr></thead>
              <tbody>
                {sheet.map((row, i) => (
                  <tr key={i}>
                    <th className="sticky left-0 z-10 border border-line bg-panel px-2 font-normal text-ink-3">{i + 1}</th>
                    {row.map((raw, j) => {
                      const on = r === i && c === j;
                      const shown = on && editing ? raw : valueOf(sheet, i, j);
                      return (
                        <td key={j} className="border border-line p-0">
                          <input
                            data-cell={`${i}-${j}`} aria-label={`${columnName(j)}${i + 1}`} value={shown} className={`h-8 w-full bg-transparent px-2 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${isNumber(shown) ? "text-right tabular-nums" : ""}`}
                            onFocus={() => (setAt([i, j]), setEditing(true))} onBlur={() => setEditing(false)} onChange={(e) => set(i, j, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); move(i + 1, j); }
                              else if (e.key === "ArrowUp") { e.preventDefault(); move(i - 1, j); }
                            }}
                            onPaste={(e) => {
                              const text = e.clipboardData.getData("text/plain");
                              if (!/[\t\n]/.test(text)) return;
                              e.preventDefault();
                              const add = parseCsv(text, "\t");
                              setSheet((s) => pad(Array.from({ length: Math.max(s.length, i + add.length) }, (_, y) => Array.from({ length: Math.max(s[0].length, j + add[0].length) }, (_, x) => add[y - i]?.[x - j] ?? s[y]?.[x] ?? ""))));
                            }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <Assistant sheet context={() => ({ text: trim(sheet).map((row) => row.map((x) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(",")).join("\n"), selected: false })} onUse={(text) => setSheet(pad(sheetFrom(text)))} />
      </div>
    </div>
  );
}
