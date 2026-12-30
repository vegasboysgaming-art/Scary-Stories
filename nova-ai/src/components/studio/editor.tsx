"use client";

import clsx from "clsx";
import { ArrowLeft, Captions, Download, Film, Mic, Music, Pause, Play, Plus, Redo2, Scissors, SkipBack, Trash2, Type, Undo2, Volume2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Dialog, Field, IconButton, Loading, Menu, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { downloadUrl, isBusy, mediaUrl, useAutosave } from "@/lib/creations";
import { captions, overlap, starts, totalSeconds, type AudioItem, type Clip, type Timeline } from "@/lib/timeline";
import type { Creation, Word } from "@/lib/types";
import { goTo, useAppStore } from "@/store/app";
import { AssetPicker, Empty, useTask } from "./controls";
import { clock, Pending } from "./media";
import { Range } from "./voices";

const EMPTY: Omit<Timeline, "clips"> & { clips: Clip[] } = { aspect: "16:9", height: 720, fps: 30, clips: [], audio: [], texts: [], roomTone: false };
const LOOKS = { "": "None", warm: "Warm", cool: "Cool", mono: "Black and white", film: "Film", vivid: "Vivid" };
const CSS_LOOKS: Record<string, string> = { warm: "sepia(.25) saturate(1.15)", cool: "saturate(.9) hue-rotate(10deg)", mono: "grayscale(1)", film: "contrast(1.08) saturate(.85)", vivid: "saturate(1.4) contrast(1.05)" };
const NEXT = { cut: "Straight cut", dissolve: "Dissolve", black: "Fade through black", slide: "Slide", wipe: "Wipe" };
const TRACKS = [["voice", "Voices"], ["sound", "Sounds"], ["music", "Music"]] as const;
type Pick = { type: "clip" | "audio" | "text"; i: number } | null;
const DEFAULT_CLIP = { volume: 1, fit: "cover", look: "", next: "cut" } as const;
const round = (n: number) => Math.round(n * 100) / 100;

/** Opens a saved edit, or starts one. */
export function EditorPage({ id, add }: { id: string; add?: string }) {
  const store = useAppStore();
  const router = useRouter();
  const [edit, setEdit] = useState<{ id: string; title: string; timeline: Timeline } | null>(null);
  const [gone, setGone] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      if (id !== "new") {
        const { creation } = await api<{ creation: Creation }>(`/api/creations/${id}`);
        const content = creation.content as { timeline?: Timeline };
        return setEdit({ id, title: creation.title, timeline: { ...EMPTY, ...content?.timeline } as Timeline });
      }
      const timeline = structuredClone(EMPTY) as Timeline;
      if (add) {
        const { creation: c } = await api<{ creation: Creation }>(`/api/creations/${add}`);
        if (c.mime?.startsWith("audio/")) timeline.audio.push({ id: c.id, title: c.title, track: c.kind === "music" ? "music" : "voice", at: 0, from: 0, to: c.duration ?? 5, volume: 1, fade: 0, loop: false, tempo: 1 });
        else timeline.clips.push(asClip(c));
        if (c.width && c.height) timeline.aspect = c.width > c.height * 1.2 ? "16:9" : c.height > c.width * 1.2 ? "9:16" : "1:1";
      }
      const { creation } = await api<{ creation: Creation }>("/api/creations", { method: "POST", body: { kind: "edit", title: "Untitled edit", content: { timeline } } });
      router.replace(`/video/edit/${creation.id}`);
    })().catch((e) => {
      setGone(true);
      store.getState().fail(e);
    });
  }, [id, add, store, router]);
  if (gone) return <div className="p-8"><Empty title="This edit couldn’t be opened"><Link href="/video?tab=edits" className="text-accent underline">See your edits</Link></Empty></div>;
  if (!edit) return <Loading label="Opening the editor" />;
  return <Editor edit={edit} />;
}

const asClip = (c: Creation): Clip => ({ id: c.id, kind: c.mime?.startsWith("image/") ? "image" : "video", title: c.title, from: 0, to: c.mime?.startsWith("image/") ? 4 : (c.duration ?? 5), ...DEFAULT_CLIP });

function Editor({ edit }: { edit: { id: string; title: string; timeline: Timeline } }) {
  const store = useAppStore();
  const [title, setTitle] = useState(edit.title);
  const [history, setHistory] = useState<{ past: Timeline[]; now: Timeline; next: Timeline[] }>({ past: [], now: edit.timeline, next: [] });
  const t = history.now;
  const [picked, setPicked] = useState<Pick>(null);
  const [adding, setAdding] = useState<"clip" | "voice" | "sound" | "music" | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [zoom, setZoom] = useState(1);
  const total = totalSeconds(t.clips);
  const at = useMemo(() => starts(t.clips), [t.clips]);
  const scale = Math.max(8, Math.min(120, (900 / Math.max(total, 8)) * zoom));

  const change = useCallback((make: (t: Timeline) => Timeline) => setHistory((h) => ({ past: [...h.past.slice(-60), h.now], now: make(h.now), next: [] })), []);
  const patchClip = (i: number, c: Partial<Clip>) => change((x) => ({ ...x, clips: x.clips.map((y, k) => (k === i ? { ...y, ...c } : y)) }));
  const patchAudio = (i: number, c: Partial<AudioItem>) => change((x) => ({ ...x, audio: x.audio.map((y, k) => (k === i ? { ...y, ...c } : y)) }));
  const patchText = (i: number, c: Partial<Timeline["texts"][number]>) => change((x) => ({ ...x, texts: x.texts.map((y, k) => (k === i ? { ...y, ...c } : y)) }));
  const undo = () => setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next] } : h));
  const redo = () => setHistory((h) => (h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h));
  const saving = useAutosave(useMemo(() => ({ title, t }), [title, t]), (v) =>
    api(`/api/creations/${edit.id}`, { method: "PATCH", body: { title: v.title.trim() || "Untitled edit", content: { timeline: v.t } } }).catch((e) => {
      store.getState().fail(e);
      throw e;
    }),
  );
  const remove = () => {
    if (!picked) return;
    const { type, i } = picked;
    change((x) => (type === "clip" ? { ...x, clips: x.clips.filter((_, k) => k !== i) } : type === "audio" ? { ...x, audio: x.audio.filter((_, k) => k !== i) } : { ...x, texts: x.texts.filter((_, k) => k !== i) }));
    setPicked(null);
  };
  /** Cuts the clip under the playhead in two. */
  const split = () => {
    const i = at.findLastIndex((s) => s <= time);
    const c = t.clips[i];
    if (!c) return;
    const cut = round(c.from + time - at[i]);
    if (cut - c.from < 0.2 || c.to - cut < 0.2) return store.getState().toast("Move the playhead further into a clip to split it.");
    change((x) => ({ ...x, clips: x.clips.flatMap((y, k) => (k === i ? [{ ...y, to: cut, next: "cut" as const }, { ...y, from: cut }] : [y])) }));
  };
  const addFiles = (list: Creation[]) => {
    if (adding === "clip") change((x) => ({ ...x, clips: [...x.clips, ...list.map(asClip)] }));
    else if (adding) {
      let start = adding === "music" ? 0 : round(time);
      const items = list.map((c) => {
        const item: AudioItem = { id: c.id, title: c.title, track: adding, at: start, from: 0, to: c.duration ?? 5, volume: adding === "music" ? 0.6 : 1, fade: adding === "music" ? 1.5 : 0, loop: adding === "music", tempo: 1 };
        start = round(start + (c.duration ?? 5));
        return item;
      });
      change((x) => ({ ...x, audio: [...x.audio, ...items] }));
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select,dialog,[contenteditable]")) return;
      if (e.key === " " && !(e.target as HTMLElement).closest("button")) {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const selected = picked && (picked.type === "clip" ? t.clips[picked.i] : picked.type === "audio" ? t.audio[picked.i] : t.texts[picked.i]);
  const seekTo = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setTime(Math.min(total, Math.max(0, (e.clientX - box.left) / scale)));
  };
  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <Link href="/video?tab=edits" aria-label="Back to your edits" className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-ink/8"><ArrowLeft size={18} /></Link>
        <input aria-label="Name of this edit" className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 font-medium hover:bg-ink/5" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <span role="status" className="text-sm text-ink-3">{saving === "saved" ? "Saved" : saving === "saving" ? "Saving…" : "Not saved"}</span>
        <IconButton label="Undo" disabled={!history.past.length} onClick={undo}><Undo2 size={17} /></IconButton>
        <IconButton label="Redo" disabled={!history.next.length} onClick={redo}><Redo2 size={17} /></IconButton>
        <Button disabled={!t.clips.length} onClick={() => (setPlaying(false), setExporting(true))}><Download size={16} /> Export</Button>
      </header>

      <div className="grid min-h-0 flex-1 md:grid-cols-[1fr_310px]">
        <div className="flex min-h-64 min-w-0 flex-col bg-black/40">
          <Stage t={t} at={at} time={time} playing={playing} total={total} onTime={setTime} onEnd={() => setPlaying(false)} />
          <div className="flex items-center justify-center gap-2 border-t border-line py-1.5">
            <IconButton label="Back to the start" onClick={() => setTime(0)}><SkipBack size={17} /></IconButton>
            <IconButton label={playing ? "Pause" : "Play"} disabled={!t.clips.length} onClick={() => (time >= total - 0.05 && setTime(0), setPlaying(!playing))}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</IconButton>
            <span className="w-24 text-sm text-ink-2 tabular-nums">{clock(time)} / {clock(total)}</span>
          </div>
        </div>
        <aside className="overflow-y-auto border-l border-line bg-raised p-4 max-md:max-h-72 max-md:border-t max-md:border-l-0" aria-label="Settings">
          {!selected || !picked ? (
            <Project t={t} change={change} />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-medium">{"text" in selected ? "Text" : selected.title || "Untitled"}</p>
                <IconButton label="Delete" onClick={remove}><Trash2 size={16} /></IconButton>
              </div>
              {picked.type === "clip" && <ClipPanel c={selected as Clip} last={picked.i === t.clips.length - 1} set={(c) => patchClip(picked.i, c)} index={picked.i} count={t.clips.length} move={(by) => {
                change((x) => {
                  const clips = [...x.clips];
                  const [c] = clips.splice(picked.i, 1);
                  clips.splice(picked.i + by, 0, c);
                  return { ...x, clips };
                });
                setPicked({ type: "clip", i: picked.i + by });
              }} />}
              {picked.type === "audio" && <AudioPanel a={selected as AudioItem} set={(c) => patchAudio(picked.i, c)} />}
              {picked.type === "text" && <TextPanel x={selected as Timeline["texts"][number]} set={(c) => patchText(picked.i, c)} />}
            </div>
          )}
        </aside>
      </div>

      <section aria-label="Timeline" className="border-t border-line bg-panel">
        <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-1.5">
          <Button variant="ghost" size="sm" onClick={() => setAdding("clip")}><Film size={15} /> Clip</Button>
          <Button variant="ghost" size="sm" onClick={() => setAdding("voice")}><Mic size={15} /> Voice</Button>
          <Button variant="ghost" size="sm" onClick={() => setAdding("sound")}><Volume2 size={15} /> Sound</Button>
          <Button variant="ghost" size="sm" onClick={() => setAdding("music")}><Music size={15} /> Music</Button>
          <Button variant="ghost" size="sm" disabled={!t.clips.length} onClick={() => {
            change((x) => ({ ...x, texts: [...x.texts, { text: "Your text", at: round(time), to: round(Math.min(total, time + 3)), place: "middle", size: "large", color: "#ffffff", box: false, subtitle: false }] }));
            setPicked({ type: "text", i: t.texts.length });
          }}><Type size={15} /> Text</Button>
          <Subtitles t={t} at={at} change={change} />
          <Button variant="ghost" size="sm" disabled={!t.clips.length} onClick={split}><Scissors size={15} /> Split</Button>
          <label className="ml-auto flex items-center gap-2 text-sm text-ink-2">Zoom <input type="range" min={0.5} max={6} step={0.1} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="w-24" /></label>
        </div>
        {!t.clips.length && !t.audio.length ? (
          <button type="button" onClick={() => setAdding("clip")} className="m-3 flex h-28 w-[calc(100%-24px)] items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-ink-2 hover:text-ink"><Plus size={18} /> Add your first clip</button>
        ) : (
          <div className="flex max-h-72 overflow-auto">
            <div className="sticky left-0 z-10 w-18 shrink-0 bg-panel text-xs text-ink-3">
              <div className="h-6" />
              {["Video", "Text", "Voices", "Sounds", "Music"].map((n) => <div key={n} className={clsx("flex items-center px-3", n === "Video" ? "h-15" : "h-9")}>{n}</div>)}
            </div>
            <div className="relative" style={{ width: Math.max(total, 4) * scale + 80 }}>
              <div className="h-6 cursor-pointer touch-none border-b border-line" role="slider" aria-label="Playhead" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(time)} tabIndex={0} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seekTo(e); }} onPointerMove={(e) => e.buttons && seekTo(e)} onKeyDown={(e) => { if (e.key === "ArrowRight") setTime(Math.min(total, time + 0.5)); if (e.key === "ArrowLeft") setTime(Math.max(0, time - 0.5)); }}>
                {Array.from({ length: Math.floor(total / tick(scale)) + 1 }, (_, i) => <span key={i} className="pointer-events-none absolute text-[11px] text-ink-3 tabular-nums" style={{ left: i * tick(scale) * scale + 3 }}>{clock(i * tick(scale))}</span>)}
              </div>
              <div className="relative h-15">
                {t.clips.map((c, i) => <Block key={i} label={c.title || "Clip"} left={at[i] * scale} width={(c.to - c.from) * scale} on={picked?.type === "clip" && picked.i === i} onPick={() => setPicked({ type: "clip", i })} className="top-1 h-13 bg-accent-soft" />)}
              </div>
              <div className="relative h-9">
                {t.texts.map((x, i) => <Block key={i} label={x.text} left={x.at * scale} width={(x.to - x.at) * scale} on={picked?.type === "text" && picked.i === i} onPick={() => setPicked({ type: "text", i })} onMove={(d) => patchText(i, { at: round(Math.max(0, x.at + d / scale)), to: round(Math.max(0.1, x.to + d / scale)) })} className="top-0.5 h-8 bg-ink/10" />)}
              </div>
              {TRACKS.map(([track]) => (
                <div key={track} className="relative h-9">
                  {t.audio.map((a, i) => a.track === track && <Block key={i} label={a.title || track} left={a.at * scale} width={(a.loop ? Math.max(total - a.at, 1) : (a.to - a.from) / a.tempo) * scale} on={picked?.type === "audio" && picked.i === i} onPick={() => setPicked({ type: "audio", i })} onMove={(d) => patchAudio(i, { at: round(Math.max(0, a.at + d / scale)) })} className={clsx("top-0.5 h-8", track === "voice" ? "bg-[#4fd1ff]/25" : track === "music" ? "bg-[#b06bff]/25" : "bg-[#5ee0a0]/20")} />)}
                </div>
              ))}
              <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-ink" style={{ left: time * scale }} />
            </div>
          </div>
        )}
      </section>
      <AssetPicker open={adding !== null} onClose={() => setAdding(null)} kinds={adding === "clip" ? ["video", "image"] : adding === "music" ? ["music", "audio"] : ["audio"]} title={adding === "clip" ? "Add a video or picture" : `Add ${adding ?? ""}`} onPick={addFiles} many />
      {exporting && <Exporter t={t} change={change} title={title} total={total} onClose={() => setExporting(false)} />}
    </div>
  );
}
const tick = (scale: number) => [1, 2, 5, 10, 30, 60].find((s) => s * scale > 60) ?? 120;

function Block({ label, left, width, on, onPick, onMove, className }: { label: string; left: number; width: number; on: boolean; onPick: () => void; onMove?: (px: number) => void; className?: string }) {
  const from = useRef(0);
  const [drag, setDrag] = useState(0);
  return (
    <button
      type="button" aria-pressed={on} title={label} style={{ left: left + drag, width: Math.max(6, width - 2) }}
      className={clsx("absolute touch-none truncate rounded-md border px-2 text-left text-xs", on ? "border-accent ring-1 ring-accent" : "border-line-strong", onMove && "cursor-grab active:cursor-grabbing", className)}
      onClick={onPick}
      onPointerDown={(e) => {
        from.current = e.clientX;
        if (onMove) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => onMove && e.buttons && setDrag(e.clientX - from.current)}
      onPointerUp={() => {
        if (onMove && Math.abs(drag) > 3) onMove(drag);
        setDrag(0);
      }}
    >
      {label}
    </button>
  );
}

/** Plays the edit from the real files. Transitions and levels are approximate here; the export is exact. */
function Stage({ t, at, time, playing, total, onTime, onEnd }: { t: Timeline; at: number[]; time: number; playing: boolean; total: number; onTime: (n: number) => void; onEnd: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const sounds = useRef(new Map<string, HTMLAudioElement>());
  const now = useRef(time);
  useEffect(() => {
    now.current = time;
  }, [time]);
  const i = Math.max(0, at.findLastIndex((s) => s <= time + 0.001));
  const clip = t.clips[i];
  const local = clip ? clip.from + time - (at[i] ?? 0) : 0;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const step = (n: number) => {
      const next = now.current + (n - last) / 1000;
      last = n;
      if (next >= total) {
        onTime(total);
        return onEnd();
      }
      onTime(next);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, total, onTime, onEnd]);
  useEffect(() => {
    const v = video.current;
    if (!v || clip?.kind !== "video") return;
    v.volume = Math.min(1, clip.volume);
    if (Math.abs(v.currentTime - local) > (playing ? 0.3 : 0.03)) v.currentTime = local;
    if (playing && v.paused) void v.play().catch(() => {});
    if (!playing && !v.paused) v.pause();
  }, [local, playing, clip]);
  useEffect(() => {
    const map = sounds.current;
    t.audio.forEach((a, k) => {
      const key = `${k}:${a.id}`;
      const length = (a.to - a.from) / a.tempo;
      const inside = time >= a.at && (a.loop ? time < total : time < a.at + length);
      let el = map.get(key);
      if (!inside || !playing) return el?.pause();
      if (!el) map.set(key, (el = new Audio(mediaUrl(a.id))));
      const into = (time - a.at) * a.tempo;
      const wanted = a.from + (a.loop ? into % Math.max(0.1, a.to - a.from) : into);
      el.volume = Math.min(1, a.volume * (a.track === "music" ? 0.5 : 1));
      el.playbackRate = a.tempo;
      if (Math.abs(el.currentTime - wanted) > 0.35) el.currentTime = wanted;
      if (el.paused) void el.play().catch(() => {});
    });
  }, [time, playing, t.audio, total]);
  useEffect(() => {
    const map = sounds.current;
    return () => map.forEach((a) => a.pause());
  }, []);
  const fade = clip && i < t.clips.length - 1 && overlap(t.clips, i) > 0 ? Math.min(1, ((at[i + 1] ?? total) - time) / overlap(t.clips, i) + 0.3) : 1;
  const words = t.texts.filter((x) => time >= x.at && time < x.to);
  return (
    <div className="grid min-h-0 flex-1 place-items-center p-3">
      <div className="@container relative max-h-full max-w-full overflow-hidden bg-black" style={{ aspectRatio: t.aspect.replace(":", " / "), height: t.aspect === "16:9" ? undefined : "100%", width: t.aspect === "16:9" ? "min(100%, calc((100dvh - 430px) * 16 / 9))" : undefined }}>
        {clip?.kind === "video" ? (
          <video ref={video} key={clip.id} src={mediaUrl(clip.id)} playsInline preload="auto" className={clsx("h-full w-full", clip.fit === "cover" ? "object-cover" : "object-contain")} style={{ filter: CSS_LOOKS[clip.look], opacity: fade }} />
        ) : clip ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(clip.id)} alt="" className={clsx("h-full w-full", clip.fit === "cover" ? "object-cover" : "object-contain")} style={{ filter: CSS_LOOKS[clip.look], opacity: fade }} />
        ) : (
          <p className="absolute inset-0 grid place-items-center text-sm text-white/60">Your video plays here</p>
        )}
        {words.map((x, k) => (
          <p key={k} className={clsx("absolute inset-x-[6%] text-center font-semibold whitespace-pre-wrap", x.place === "top" ? "top-[7%]" : x.place === "middle" ? "top-1/2 -translate-y-1/2" : "bottom-[8%]", x.size === "large" ? "text-[7cqw]" : x.size === "medium" ? "text-[4.6cqw]" : "text-[3.4cqw]")} style={{ color: x.color, textShadow: "0 1px 6px #000c" }}>
            <span className={clsx(x.box && "bg-black/65 box-decoration-clone px-[.35em]")}>{x.text}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

type Change = (make: (t: Timeline) => Timeline) => void;
function Project({ t, change }: { t: Timeline; change: Change }) {
  return (
    <div className="space-y-4">
      <p className="font-medium">Whole video</p>
      <Field label="Shape">{(p) => <select {...p} className="field" value={t.aspect} onChange={(e) => change((x) => ({ ...x, aspect: e.target.value as Timeline["aspect"] }))}><option value="16:9">Wide, 16:9</option><option value="9:16">Tall, 9:16</option><option value="1:1">Square, 1:1</option></select>}</Field>
      <Switch label="Room tone" description="A very quiet background, so cuts don’t drop to silence." checked={t.roomTone} onChange={(roomTone) => change((x) => ({ ...x, roomTone }))} />
      <p className="text-sm text-ink-3">Click a clip, sound or text below to change it.</p>
    </div>
  );
}
const Seconds = ({ label, value, onChange, min = 0, max = 3600 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) => (
  <Field label={label}>{(p) => <input {...p} type="number" step={0.1} min={min} max={max} className="field" value={value} onChange={(e) => e.target.value !== "" && onChange(round(Math.min(max, Math.max(min, +e.target.value))))} />}</Field>
);

function ClipPanel({ c, set, last, index, count, move }: { c: Clip; set: (c: Partial<Clip>) => void; last: boolean; index: number; count: number; move: (by: number) => void }) {
  return (
    <>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={index === 0} onClick={() => move(-1)}>Earlier</Button>
        <Button variant="secondary" size="sm" disabled={index === count - 1} onClick={() => move(1)}>Later</Button>
      </div>
      {c.kind === "video" ? (
        <div className="grid grid-cols-2 gap-3">
          <Seconds label="Start at" value={round(c.from)} max={c.to - 0.1} onChange={(from) => set({ from })} />
          <Seconds label="End at" value={round(c.to)} min={c.from + 0.1} onChange={(to) => set({ to })} />
        </div>
      ) : (
        <Seconds label="Show for (seconds)" value={round(c.to)} min={0.5} max={60} onChange={(to) => set({ to })} />
      )}
      {c.kind === "video" && <Range label="Volume" min={0} max={2} step={0.05} value={c.volume} onChange={(volume) => set({ volume })} show={`${Math.round(c.volume * 100)}%`} />}
      <Field label="Colour">{(p) => <select {...p} className="field" value={c.look} onChange={(e) => set({ look: e.target.value as Clip["look"] })}>{Object.entries(LOOKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
      <Field label="Fit">{(p) => <select {...p} className="field" value={c.fit} onChange={(e) => set({ fit: e.target.value as Clip["fit"] })}><option value="cover">Fill the frame</option><option value="contain">Show everything</option></select>}</Field>
      {!last && <Field label="Into the next clip">{(p) => <select {...p} className="field" value={c.next} onChange={(e) => set({ next: e.target.value as Clip["next"] })}>{Object.entries(NEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>}
    </>
  );
}

function AudioPanel({ a, set }: { a: AudioItem; set: (c: Partial<AudioItem>) => void }) {
  return (
    <>
      <Seconds label="Plays from (seconds)" value={a.at} onChange={(at) => set({ at })} />
      <div className="grid grid-cols-2 gap-3">
        <Seconds label="Start at" value={round(a.from)} max={a.to - 0.1} onChange={(from) => set({ from })} />
        <Seconds label="End at" value={round(a.to)} min={a.from + 0.1} onChange={(to) => set({ to })} />
      </div>
      <Range label="Volume" min={0} max={2} step={0.05} value={a.volume} onChange={(volume) => set({ volume })} show={`${Math.round(a.volume * 100)}%`} />
      <Range label="Fade in and out" min={0} max={10} step={0.25} value={a.fade} onChange={(fade) => set({ fade })} show={`${a.fade} s`} />
      <Range label="Speed" min={0.5} max={2} step={0.05} value={a.tempo} onChange={(tempo) => set({ tempo })} show={`${a.tempo.toFixed(2)}×`} />
      <Switch label="Repeat to the end" checked={a.loop} onChange={(loop) => set({ loop })} />
    </>
  );
}

function TextPanel({ x, set }: { x: Timeline["texts"][number]; set: (c: Partial<Timeline["texts"][number]>) => void }) {
  return (
    <>
      <Field label="Words">{(p) => <textarea {...p} className="field min-h-20" maxLength={400} value={x.text} onChange={(e) => e.target.value && set({ text: e.target.value })} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Seconds label="Appears at" value={round(x.at)} max={x.to - 0.1} onChange={(at) => set({ at })} />
        <Seconds label="Gone at" value={round(x.to)} min={x.at + 0.1} onChange={(to) => set({ to })} />
        <Field label="Place">{(p) => <select {...p} className="field" value={x.place} onChange={(e) => set({ place: e.target.value as "top" })}><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option></select>}</Field>
        <Field label="Size">{(p) => <select {...p} className="field" value={x.size} onChange={(e) => set({ size: e.target.value as "small" })}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select>}</Field>
      </div>
      <Field label="Colour">{(p) => <input {...p} type="color" className="h-10 w-full rounded-lg border border-line-strong bg-transparent p-1" value={x.color} onChange={(e) => set({ color: e.target.value })} />}</Field>
      <Switch label="Dark box behind" checked={x.box} onChange={(box) => set({ box })} />
    </>
  );
}

/** Listens to each voice, or the clips' own sound, and writes timed captions from what was really said. */
function Subtitles({ t, at, change }: { t: Timeline; at: number[]; change: Change }) {
  const store = useAppStore();
  const task = useTask("transcribe");
  const [busy, setBusy] = useState(false);
  const has = t.texts.some((x) => x.subtitle);
  const voices = t.audio.filter((a) => a.track === "voice");
  const spoken = voices.length ? voices.map((a) => ({ id: a.id, at: a.at, from: a.from, to: a.to, tempo: a.tempo })) : t.clips.flatMap((c, i) => (c.kind === "video" && c.volume > 0 ? [{ id: c.id, at: at[i], from: c.from, to: c.to, tempo: 1 }] : []));
  const make = async () => {
    setBusy(true);
    try {
      const heard = new Map<string, { text: string; words: Word[] }>();
      for (const id of new Set(spoken.map((s) => s.id))) {
        const { creations } = await api<{ creations: Creation[] }>("/api/generate", { method: "POST", body: { model: task.model!.id, task: "transcribe", inputs: [{ role: "audio", id }], note: { title: "Subtitles" } } });
        let c = creations[0];
        while (isBusy(c)) {
          await new Promise((r) => setTimeout(r, 1500));
          c = (await api<{ creations: Creation[] }>(`/api/creations?ids=${c.id}`)).creations[0];
        }
        if (c.status === "failed") throw new Error(c.error ?? "The words couldn't be made out.");
        heard.set(id, (await api<{ creation: Creation }>(`/api/creations/${c.id}`)).creation.content as { text: string; words: Word[] });
      }
      const cues = spoken.flatMap((s) => {
        const h = heard.get(s.id)!;
        const words = h.words.filter((w) => w.end > s.from && w.start < s.to);
        if (!words.length) return h.text.trim() && !h.words.length ? captions(h.text, s.at, s.at + (s.to - s.from) / s.tempo) : [];
        const lines: Word[][] = [];
        for (const w of words) {
          const line = lines.at(-1);
          if (!line || line.map((x) => x.text).join(" ").length + w.text.length > 40 || w.start - line.at(-1)!.end > 0.8 || /[.!?]$/.test(line.at(-1)!.text)) lines.push([w]);
          else line.push(w);
        }
        return lines.map((l) => ({ text: l.map((w) => w.text.trim()).join(" "), at: s.at + (Math.max(l[0].start, s.from) - s.from) / s.tempo, to: s.at + (Math.min(l.at(-1)!.end, s.to) - s.from) / s.tempo + 0.1 }));
      });
      if (!cues.length) return store.getState().toast("Nobody seems to be speaking in this video.");
      change((x) => ({ ...x, texts: [...x.texts.filter((y) => !y.subtitle), ...cues.map((c) => ({ text: c.text, at: round(c.at), to: round(c.to), place: "bottom" as const, size: "small" as const, color: "#ffffff", box: true, subtitle: true }))] }));
    } catch (e) {
      store.getState().fail(e);
    } finally {
      setBusy(false);
      void store.getState().refreshPlan();
    }
  };
  if (has)
    return (
      <Menu label="Subtitles" trigger={(p) => <button {...p} type="button" className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm hover:bg-ink/8"><Captions size={15} /> {busy ? "Listening…" : "Subtitles"}</button>}
        items={[...(task.connected ? [{ label: "Make them again", onSelect: () => void make() }] : []), { label: "Remove subtitles", danger: true, onSelect: () => change((x) => ({ ...x, texts: x.texts.filter((y) => !y.subtitle) })) }]} />
    );
  return <Button variant="ghost" size="sm" busy={busy} disabled={!task.connected || !spoken.length} title={task.connected ? undefined : "Needs a transcription provider"} onClick={make}><Captions size={15} /> {busy ? "Listening…" : "Add subtitles"}</Button>;
}

function Exporter({ t, change, title, total, onClose }: { t: Timeline; change: Change; title: string; total: number; onClose: () => void }) {
  const store = useAppStore();
  const [job, setJob] = useState<Creation | null>(null);
  const [starting, setStarting] = useState(false);
  const id = job && isBusy(job) ? job.id : null;
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => void api<{ creations: Creation[] }>(`/api/creations?ids=${id}`).then((r) => r.creations[0] && setJob(r.creations[0]), () => {}), 2000);
    return () => clearInterval(timer);
  }, [id]);
  return (
    <Dialog open onClose={onClose} title="Export">
      {job?.status === "ready" ? (
        <div className="space-y-4">
          <video src={mediaUrl(job.id)} controls playsInline className="max-h-80 w-full rounded-xl bg-black" />
          <p className="text-sm text-ink-2">{job.width} × {job.height}, {clock(job.duration)}. It’s in My Creations.</p>
          <div className="flex gap-2">
            <a href={downloadUrl(job.id)} className="nova flex h-10 flex-1 items-center justify-center gap-2 rounded-xl font-medium"><Download size={16} /> Download MP4</a>
            <Button variant="secondary" onClick={() => goTo(`/video?tool=upscale_video&from=${job.id}`)}>Upscale</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Size">{(p) => <select {...p} className="field" disabled={Boolean(id)} value={t.height} onChange={(e) => change((x) => ({ ...x, height: +e.target.value as 480 }))}>{[480, 720, 1080].map((h) => <option key={h} value={h}>{h}p</option>)}</select>}</Field>
            <Field label="Frame rate">{(p) => <select {...p} className="field" disabled={Boolean(id)} value={t.fps} onChange={(e) => change((x) => ({ ...x, fps: +e.target.value as 24 }))}>{[24, 30, 60].map((f) => <option key={f} value={f}>{f} a second</option>)}</select>}</Field>
          </div>
          <p className="text-sm text-ink-2">{clock(total)} long, saved as an MP4. Exporting costs no credits. To go larger than your clips really are, upscale the finished video.</p>
          {job && <div className="h-28 rounded-xl border border-line"><Pending creation={job} /></div>}
          <Button className="w-full" busy={starting || Boolean(id)} onClick={async () => {
            setStarting(true);
            try {
              setJob((await api<{ creations: Creation[] }>("/api/render", { method: "POST", body: { do: "render", title, timeline: { ...t, texts: t.texts.filter((x) => x.at < total) } } })).creations[0]);
            } catch (e) {
              store.getState().fail(e);
            }
            setStarting(false);
          }}>{id ? "Exporting…" : "Export video"}</Button>
        </div>
      )}
    </Dialog>
  );
}
