"use client";

import { FolderPlus, Pencil, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, ConfirmDialog, Dialog, Field, IconButton } from "@/components/ui";
import { api } from "@/lib/api";
import { useCreation, useCreations, useUpload } from "@/lib/creations";
import type { Creation, CreationKind, Folder } from "@/lib/types";
import { goTo, useApp, useAppStore } from "@/store/app";
import { Empty, Page } from "./controls";
import { CreationDialog, CreationTile, projectPath } from "./media";

const KINDS: { label: string; kinds?: CreationKind[] }[] = [
  { label: "Everything" }, { label: "Images", kinds: ["image"] }, { label: "Videos", kinds: ["video", "edit"] }, { label: "Audio", kinds: ["audio", "story"] }, { label: "Music", kinds: ["music"] },
  { label: "Documents", kinds: ["document"] }, { label: "Code", kinds: ["code"] }, { label: "Research", kinds: ["research"] },
];

export function Creations({ show }: { show?: string }) {
  const store = useAppStore();
  const plan = useApp((s) => s.plan);
  const [kind, setKind] = useState(0);
  const [folder, setFolder] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const { items, more, error, add, patch, drop, loadMore } = useCreations({ kind: KINDS[kind].kinds, folder, q });
  const [folders, setFolders] = useState<Folder[]>([]);
  const [naming, setNaming] = useState<Folder | "new" | null>(null);
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState<Folder | null>(null);
  const [open, setOpen] = useState<Creation | null>(null);
  const [project, setProject] = useState<Creation | null>(null);
  useCreation(show, setOpen);
  const { upload, busy } = useUpload();
  const picker = useRef<HTMLInputElement>(null);
  const load = () => api<{ folders: Folder[] }>("/api/folders").then((r) => setFolders(r.folders), () => {});
  useEffect(() => void load(), []);
  const used = plan.storage_limit_mb ? Math.min(100, (plan.storage_used / (plan.storage_limit_mb * 1e6)) * 100) : 0;
  const shown = open ?? project;
  return (
    <Page
      title="My Creations" wide intro="Only you can see what’s in here."
      actions={
        <>
          <Button variant="secondary" onClick={() => (setName(""), setNaming("new"))}><FolderPlus size={16} /> New folder</Button>
          <Button variant="secondary" busy={busy} onClick={() => picker.current?.click()}><Upload size={16} /> {busy ? "Uploading…" : "Upload"}</Button>
          <input ref={picker} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/*" onChange={async (e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; add(await upload(list)); }} />
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="search" aria-label="Search your creations" placeholder="Search by name or prompt" className="field max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Type">
          {KINDS.map((k, i) => <button key={k.label} type="button" aria-pressed={i === kind} onClick={() => setKind(i)} className={`h-9 rounded-lg px-3 text-[15px] ${i === kind ? "bg-accent-soft font-medium" : "text-ink-2 hover:text-ink"}`}>{k.label}</button>)}
        </div>
      </div>
      {folders.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Folder">
          <button type="button" aria-pressed={!folder} onClick={() => setFolder(null)} className={`h-9 rounded-full border px-3.5 text-sm ${folder ? "border-line text-ink-2" : "border-accent bg-accent-soft"}`}>All folders</button>
          {folders.map((f) => (
            <span key={f.id} className={`flex h-9 items-center rounded-full border text-sm ${folder === f.id ? "border-accent bg-accent-soft" : "border-line"}`}>
              <button type="button" aria-pressed={folder === f.id} onClick={() => setFolder(f.id)} className="h-full pr-1 pl-3.5">{f.name}</button>
              {folder === f.id ? (
                <>
                  <IconButton label={`Rename ${f.name}`} className="!size-7" onClick={() => (setName(f.name), setNaming(f))}><Pencil size={13} /></IconButton>
                  <IconButton label={`Delete ${f.name}`} className="!size-7" onClick={() => setDeleting(f)}><Trash2 size={13} /></IconButton>
                </>
              ) : <span className="w-2.5" />}
            </span>
          ))}
        </div>
      )}
      {error && <p role="alert" className="mb-4 text-ember">{error}</p>}
      {items?.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {items.map((c) => <CreationTile key={c.id} creation={c} square onOpen={() => (projectPath(c) ? setProject(c) : setOpen(c))} />)}
        </div>
      ) : items && <Empty title={q ? `Nothing matches “${q}”` : folder ? "This folder is empty" : "Nothing here yet"}>{!q && !folder && <>Everything you make is kept here. <button type="button" className="text-accent underline" onClick={() => goTo("/home")}>Make something</button></>}</Empty>}
      {more && <Button variant="secondary" className="mx-auto mt-5 block" onClick={loadMore}>Show more</Button>}
      <p className="mt-8 text-sm text-ink-3">{(plan.storage_used / 1e9).toFixed(2)} GB used{plan.storage_limit_mb ? ` of ${(plan.storage_limit_mb / 1000).toLocaleString()} GB (${Math.round(used)}%)` : ""}</p>

      <CreationDialog creation={shown && (items?.find((c) => c.id === shown.id) ?? shown)} onClose={() => (setOpen(null), setProject(null))} onChange={(id, c) => { patch(id, c); setOpen((o) => o && { ...o, ...c }); }} onDelete={(id) => { drop(id); setOpen(null); setProject(null); }} />
      <Dialog open={naming !== null} onClose={() => setNaming(null)} title={naming === "new" ? "New folder" : "Rename folder"}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(naming === "new" ? "/api/folders" : `/api/folders/${(naming as Folder).id}`, { method: naming === "new" ? "POST" : "PATCH", body: { name } });
            await load();
            setNaming(null);
          } catch (err) {
            store.getState().fail(err);
          }
        }}>
          <Field label="Name">{(p) => <input {...p} autoFocus required maxLength={80} className="field" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Button type="submit" className="mt-4 w-full">Save</Button>
        </form>
      </Dialog>
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} title={`Delete “${deleting?.name}”?`} action="Delete folder" body={<p>What’s inside stays in My Creations.</p>} onConfirm={async () => {
        try {
          await api(`/api/folders/${deleting!.id}`, { method: "DELETE" });
          setFolder(null);
          await load();
        } catch (e) {
          store.getState().fail(e);
        }
      }} />
    </Page>
  );
}
