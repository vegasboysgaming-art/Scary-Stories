"use client";

import clsx from "clsx";
import { AudioLines, CircleAlert, Code2, Download, FileText, Film, FolderInput, Globe, Music, Pencil, Play, Send, Sparkles, Telescope, Trash2, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass, ConfirmDialog, Dialog, Field, Menu, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { downloadUrl, isBusy, mediaUrl } from "@/lib/creations";
import { fullDate } from "@/lib/format";
import { qualityName } from "@/lib/timeline";
import type { CommunityProfile, Creation, CreationKind, Folder } from "@/lib/types";
import { goTo, useApp, useAppStore } from "@/store/app";

export const KIND_ICON: Record<CreationKind, typeof Film> = {
  image: Sparkles, video: Film, audio: AudioLines, music: Music, document: FileText, code: Code2, research: Telescope, edit: Film, story: AudioLines,
};
export const clock = (s: number | null | undefined) => (s == null ? "" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

/** Where a project opens. Null for finished files, which open in place. */
export const projectPath = (c: Creation) =>
  ({ document: `/documents/${c.id}`, code: `/code/${c.id}`, research: `/research?open=${c.id}`, edit: `/video/edit/${c.id}`, story: `/audio?tab=story&open=${c.id}` })[c.kind as string] ?? null;

export function Pending({ creation, compact }: { creation: Creation; compact?: boolean }) {
  const failed = creation.status === "failed";
  return (
    <div className={clsx("grid h-full w-full place-items-center overflow-hidden p-3 text-center", !failed && "sky")} role={failed ? undefined : "status"}>
      {failed ? (
        <div>
          <CircleAlert size={20} className="mx-auto text-ember" />
          {!compact && <p className="mt-2 text-sm text-ink-2">{creation.error || "This one didn't work. You weren't charged."}</p>}
        </div>
      ) : (
        <div className="w-full max-w-40">
          <p className="shimmer text-sm font-medium">{creation.status === "queued" ? "Waiting its turn" : "Making it"}</p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink/10">
            <div className={clsx("nova h-full rounded-full transition-[width]", creation.progress === null && "animate-pulse")} style={{ width: `${Math.max(8, creation.progress ?? 35)}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

/** One thing in a grid. Pictures and videos keep their own shape. */
export function CreationTile({ creation: c, onOpen, square }: { creation: Creation; onOpen: () => void; square?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const Icon = KIND_ICON[c.kind];
  const aspect = typeof c.params.aspect === "string" && /^\d+:\d+$/.test(c.params.aspect) ? c.params.aspect.replace(":", " / ") : "1 / 1";
  const visual = c.mime?.startsWith("image/") || c.mime?.startsWith("video/");
  const shape = square ? "1 / 1" : c.width && c.height ? `${c.width} / ${c.height}` : c.status === "ready" && !visual ? "4 / 3" : aspect;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${c.title || "untitled"}`}
      onMouseEnter={() => void video.current?.play().catch(() => {})}
      onMouseLeave={() => {
        if (video.current) {
          video.current.pause();
          video.current.currentTime = 0;
        }
      }}
      style={{ aspectRatio: shape }}
      className="group relative block w-full overflow-hidden rounded-xl border border-line bg-panel text-left transition-colors hover:border-accent"
    >
      {c.status !== "ready" ? (
        <Pending creation={c} />
      ) : c.mime?.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, signed files can't go through the image optimiser
        <img src={mediaUrl(c.id)} alt={c.title} loading="lazy" className={clsx("checker h-full w-full", square ? "object-cover" : "object-contain")} />
      ) : c.mime?.startsWith("video/") ? (
        <>
          <video ref={video} src={`${mediaUrl(c.id)}#t=0.1`} muted loop playsInline preload="metadata" className="h-full w-full bg-black object-cover" />
          <span className="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-xs text-white">
            <Play size={10} fill="currentColor" /> {clock(c.duration)}
          </span>
        </>
      ) : (
        <span className="sky flex h-full flex-col justify-between p-4">
          <Icon size={22} className="text-accent" />
          <span>
            <span className="line-clamp-2 font-medium">{c.title || "Untitled"}</span>
            <span className="text-sm text-ink-3">{c.duration ? clock(c.duration) : fullDate(c.updated_at)}</span>
          </span>
        </span>
      )}
      {visual && c.status === "ready" && (
        <span className="absolute inset-x-0 bottom-0 line-clamp-2 translate-y-1 bg-gradient-to-t from-black/85 to-transparent px-3 pt-8 pb-2.5 text-sm text-white opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100">
          {c.title}
        </span>
      )}
    </button>
  );
}

export function Mosaic({ items, onOpen }: { items: Creation[]; onOpen: (c: Creation) => void }) {
  return (
    <div className="columns-2 gap-3 md:columns-3 2xl:columns-4 [&>*]:mb-3 [&>*]:break-inside-avoid">
      {items.map((c) => (
        <CreationTile key={c.id} creation={c} onOpen={() => onOpen(c)} />
      ))}
    </div>
  );
}

const detail = (c: Creation) =>
  [
    c.model_name && ["Made with", c.model_name],
    c.width && c.height && ["Size", `${c.width} × ${c.height}${c.kind === "video" ? ` (${qualityName(c.width, c.height)})` : ""}`],
    c.duration && ["Length", clock(c.duration)],
    typeof c.params.voiceName === "string" && c.params.voiceName && ["Voice", c.params.voiceName],
    c.bytes > 0 && ["File", c.bytes > 1e6 ? `${(c.bytes / 1e6).toFixed(1)} MB` : `${Math.ceil(c.bytes / 1000)} KB`],
    ["Created", fullDate(c.created_at)],
  ].filter(Boolean) as [string, string][];

/** Everything you can do with a finished file. */
export function CreationDialog({
  creation: c, onClose, onChange, onDelete, onReuse,
}: {
  creation: Creation | null;
  onClose: () => void;
  onChange: (id: string, patch: Partial<Creation>) => void;
  onDelete: (id: string) => void;
  onReuse?: (c: Creation) => void;
}) {
  return (
    <Dialog open={Boolean(c)} onClose={onClose} title={c?.title || "Creation"} className="max-w-5xl">
      {c && <Details key={c.id} c={c} onClose={onClose} onChange={onChange} onDelete={onDelete} onReuse={onReuse} />}
    </Dialog>
  );
}

function Details({ c, onClose, onChange, onDelete, onReuse }: { c: Creation; onClose: () => void; onChange: (id: string, patch: Partial<Creation>) => void; onDelete: (id: string) => void; onReuse?: (c: Creation) => void }) {
  const store = useAppStore();
  const community = useApp((s) => !s.features.disabledTools.includes("community"));
  const [name, setName] = useState<string | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [posting, setPosting] = useState(false);
  const path = projectPath(c);
  useEffect(() => {
    api<{ folders: Folder[] }>("/api/folders").then((r) => setFolders(r.folders), () => {});
  }, []);
  const save = async (patch: { title?: string; folder_id?: string | null }) => {
    try {
      await api(`/api/creations/${c.id}`, { method: "PATCH", body: patch });
      onChange(c.id, patch);
    } catch (e) {
      store.getState().fail(e);
    }
  };
  const go = (to: string) => {
    onClose();
    goTo(to);
  };
  const image = c.mime?.startsWith("image/");
  const video = c.mime?.startsWith("video/");
  const audio = c.mime?.startsWith("audio/");
  const uses = [
    ...(image ? [["Edit it", `/image?tool=edit&from=${c.id}`], ["Turn it into video", `/video?tool=image_to_video&from=${c.id}`], ["Make it larger", `/image?tool=upscale&from=${c.id}`], ["Remove the background", `/image?tool=remove_background&from=${c.id}`]] : []),
    ...(video ? [["Open in the editor", `/video/edit/new?add=${c.id}`], ["Make it sharper", `/video?tool=upscale_video&from=${c.id}`], ["Match lips to a voice", `/video?tool=lipsync&from=${c.id}`], ["Get a transcript", `/audio?tab=transcribe&from=${c.id}`]] : []),
    ...(audio ? [["Put it in a video", `/video/edit/new?add=${c.id}`], ["Edit the sound", `/audio?tab=edit&from=${c.id}`], ["Clean it up", `/audio?tab=clean&from=${c.id}`], ["Get a transcript", `/audio?tab=transcribe&from=${c.id}`]] : []),
  ] as [string, string][];
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_270px]">
      <div className="grid min-h-48 place-items-center overflow-hidden rounded-xl border border-line bg-bg">
        {c.status !== "ready" ? (
          <Pending creation={c} />
        ) : image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(c.id)} alt={c.title} className="checker max-h-[62dvh] w-auto max-w-full" />
        ) : video ? (
          <video src={mediaUrl(c.id)} controls playsInline autoPlay className="max-h-[62dvh] w-full bg-black" />
        ) : audio ? (
          <div className="w-full space-y-4 p-5">
            <audio src={mediaUrl(c.id)} controls className="w-full" />
            {typeof c.params.text === "string" && <p className="max-h-60 overflow-y-auto whitespace-pre-wrap text-ink-2">{c.params.text}</p>}
          </div>
        ) : (
          <p className="p-8 text-ink-2">Open this project to see it.</p>
        )}
      </div>
      <div className="min-w-0 space-y-4">
        {name === null ? (
          <button type="button" onClick={() => setName(c.title)} className="group flex w-full items-start gap-2 text-left font-medium" aria-label="Rename">
            <span className="line-clamp-3 min-w-0 flex-1">{c.title || "Untitled"}</span>
            <Pencil size={14} className="mt-1 shrink-0 text-ink-3 group-hover:text-ink" />
          </button>
        ) : (
          <input
            autoFocus aria-label="Name" className="field" maxLength={200} value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={() => {
              if (name.trim() && name.trim() !== c.title) void save({ title: name.trim() });
              setName(null);
            }}
          />
        )}
        {c.prompt && c.prompt !== c.title && <p className="max-h-32 overflow-y-auto text-sm whitespace-pre-wrap text-ink-2">{c.prompt}</p>}
        <dl className="space-y-1 text-sm">
          {detail(c).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-ink-3">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-2">
          {path ? (
            <Button onClick={() => go(path)}>Open project</Button>
          ) : (
            c.status === "ready" && (
              <a href={downloadUrl(c.id)} className={buttonClass()}>
                <Download size={16} /> Download
              </a>
            )
          )}
          <div className="flex gap-2">
            {c.status === "ready" && uses.length > 0 && (
              <Menu label="Use it" trigger={(p) => <button {...p} type="button" className={clsx(buttonClass("secondary"), "flex-1")}><Wand2 size={16} /> Use it</button>} items={uses.map(([label, to]) => ({ label, onSelect: () => go(to) }))} />
            )}
            {onReuse && c.prompt && (
              <Button variant="secondary" className="flex-1" onClick={() => onReuse(c)}>
                Reuse prompt
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Menu
              label="Move to folder"
              trigger={(p) => <button {...p} type="button" className={clsx(buttonClass("secondary"), "flex-1")}><FolderInput size={16} /> Folder</button>}
              items={[{ label: "No folder", selected: !c.folder_id, onSelect: () => void save({ folder_id: null }) }, ...folders.map((f) => ({ label: f.name, selected: f.id === c.folder_id, onSelect: () => void save({ folder_id: f.id }) }))]}
            />
            {community && c.status === "ready" && c.mime && (
              <Button variant="secondary" className="flex-1" onClick={() => setPosting(true)}>
                <Globe size={16} /> Post
              </Button>
            )}
          </div>
          <Button variant="ghost" className="!text-ember" onClick={() => setDeleting(true)}>
            <Trash2 size={16} /> Delete
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={deleting} onClose={() => setDeleting(false)} title="Delete this?" action="Delete" body={<p>“{c.title || "Untitled"}” will be deleted for good. If you posted it, the post goes too.</p>}
        onConfirm={async () => {
          try {
            await api(`/api/creations/${c.id}`, { method: "DELETE" });
            onDelete(c.id);
            onClose();
            void store.getState().refreshPlan();
          } catch (e) {
            store.getState().fail(e);
          }
        }}
      />
      <PostDialog creation={posting ? c : null} onClose={() => setPosting(false)} />
    </div>
  );
}

/** Makes one creation public. Everything stays private until someone does this. */
export function PostDialog({ creation, onClose }: { creation: Creation | null; onClose: () => void }) {
  const store = useAppStore();
  const [me, setMe] = useState<CommunityProfile | null | undefined>(undefined);
  const [caption, setCaption] = useState("");
  const [prompt, setPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (creation) api<{ profile: CommunityProfile | null }>("/api/community/profile").then((r) => setMe(r.profile), () => setMe(null));
  }, [creation]);
  return (
    <Dialog open={Boolean(creation)} onClose={onClose} title="Post to the community">
      {me === null ? (
        <>
          <p className="text-ink-2">Choose a public name first. It’s separate from your account, and your email is never shown.</p>
          <Button className="mt-5" onClick={() => goTo("/community?join=1")}>
            Choose a name
          </Button>
        </>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await api("/api/community/posts", { method: "POST", body: { creation_id: creation!.id, caption, show_prompt: prompt } });
              store.getState().toast("Posted.");
              onClose();
            } catch (error) {
              store.getState().fail(error);
            }
            setBusy(false);
          }}
        >
          <p className="text-ink-2">Everyone signed in to this site will be able to see and hear it, as {me ? `@${me.handle}` : "you"}. You can take it down at any time.</p>
          <Field label="Caption">{(p) => <textarea {...p} className="field min-h-20" maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} />}</Field>
          <Switch label="Show the prompt" description="Lets others see how you made it." checked={prompt} onChange={setPrompt} />
          <Button type="submit" busy={busy} disabled={me === undefined} className="w-full">
            <Send size={16} /> Post
          </Button>
        </form>
      )}
    </Dialog>
  );
}

export const working = isBusy;
