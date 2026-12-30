"use client";

import clsx from "clsx";
import { ArrowLeft, Check, Clapperboard, Download, Film, LoaderCircle, Pause, Plus, RefreshCw, Scissors, Sparkles, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, buttonClass, ConfirmDialog, Dialog, Field, IconButton, Loading, Menu, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { downloadUrl, mediaUrl, useAutosave } from "@/lib/creations";
import { FILM_STYLES, heightOf, NARRATOR, speechSeconds, STAGES, type FilmSettings, type Scene, type Stage, type Story } from "@/lib/film";
import { FRAME, qualityName } from "@/lib/timeline";
import type { Creation, PlanStatus } from "@/lib/types";
import { EMOTIONS, type VoiceChoice } from "@/lib/voices";
import { goTo, useAppStore } from "@/store/app";
import { filmCredits } from "@/lib/plans";
import { Card, Credits, Empty } from "./controls";
import { clock } from "./media";
import { useCast, VoiceButton } from "./voices";

type Part = Pick<Creation, "id" | "status" | "progress" | "error" | "mime" | "width" | "height" | "duration" | "title" | "params"> & { part: string };
interface View {
  film: { id: string; title: string; idea: string; status: "writing" | "review" | "making" | "paused" | "ready"; stage: Stage; story: Story | null; settings: FilmSettings; error: string | null; notes: string[]; approved: boolean; series_id: string | null };
  parts: Part[];
  pieces: { part: string; stage: Stage; label: string; needs: string[]; credits: number }[];
  credits: { total: number; left: number };
  outputs: string[];
  about: { firstPass: string; uses: Record<string, string | null> } | null;
  missing: string[];
  plan: PlanStatus;
}

export function FilmPage({ id }: { id: string }) {
  const store = useAppStore();
  const [view, setView] = useState<View | null>(null);
  const [gone, setGone] = useState(false);
  const take = useCallback(
    (v: View) => {
      setView(v);
      store.getState().set({ plan: v.plan });
    },
    [store],
  );
  const status = view?.film.status;
  const active = !view || status === "writing" || status === "making";
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      try {
        const v = await api<View>(`/api/films/${id}`);
        if (stopped) return;
        take(v);
      } catch (e) {
        if ((e as { status?: number }).status === 404) return setGone(true);
      }
      if (!stopped) timer = setTimeout(look, 2500);
    };
    void look();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, id, take]);
  const act = useCallback(
    async (body: Record<string, unknown>) => {
      try {
        const v = await api<View & { editId?: string }>(`/api/films/${id}`, { method: "POST", body });
        if (v.editId) goTo(`/video/edit/${v.editId}`);
        else take(v);
        return true;
      } catch (e) {
        store.getState().fail(e);
        return false;
      }
    },
    [id, store, take],
  );
  if (gone) return <div className="p-8"><Empty title="This film doesn’t exist"><Link href="/video" className="text-accent underline">Back to the Video Studio</Link></Empty></div>;
  if (!view) return <Loading label="Opening the film" />;
  return <Ready key={id} view={view} act={act} take={take} />;
}

const best = (parts: Part[], ...names: string[]) => names.map((n) => parts.find((p) => p.part === n && p.status === "ready")).find(Boolean);

function Ready({ view, act, take }: { view: View; act: (b: Record<string, unknown>) => Promise<boolean>; take: (v: View) => void }) {
  const store = useAppStore();
  const { film, parts, pieces, credits } = view;
  const [busy, setBusy] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const [saved, setSaved] = useState(true);
  /** Goes up when the server changes the story itself, so the storyboard starts again from its copy. */
  const [version, setVersion] = useState(0);
  const final = best(parts, "final");
  const top = view.outputs.at(-1);
  const bigger = final && film.status === "ready" && top && heightOf(top) > Math.min(final.width!, final.height!) + 8 ? top : null;
  const shown = final ?? best(parts, "cut", "preview");
  const run = async (name: string, body: Record<string, unknown>) => {
    setBusy(name);
    await act(body);
    setBusy("");
  };
  const waiting = film.status === "paused" && !film.error && best(parts, "preview") && film.settings.pause && !film.approved;
  return (
    <div className="sky min-h-full">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-8">
        <header className="mb-5 flex flex-wrap items-center gap-3">
          <Link href="/video" aria-label="Back to the Video Studio" className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-ink/8"><ArrowLeft size={18} /></Link>
          <h1 className="font-display min-w-0 flex-1 truncate text-2xl font-semibold tracking-tight">{film.title || "New film"}</h1>
          {film.status === "making" && <Button variant="secondary" busy={busy === "pause"} onClick={() => run("pause", { action: "pause" })}><Pause size={16} /> Pause</Button>}
          {best(parts, "cut") && film.status !== "making" && <Button variant="secondary" busy={busy === "edit"} onClick={() => run("edit", { action: "edit" })}><Scissors size={16} /> Open in the editor</Button>}
          {final && <Button onClick={() => setExporting(true)}><Download size={16} /> Export</Button>}
          <Menu
            label="More" trigger={(p) => <button {...p} type="button" className={buttonClass("secondary")}>More</button>}
            items={[
              ...(film.story ? [{ label: "Keep this cast for a series", icon: <Users size={15} />, onSelect: () => setKeeping(true) }] : []),
              ...(film.status !== "making" && film.status !== "writing" ? [{ label: "Write a new storyboard", icon: <RefreshCw size={15} />, onSelect: () => setRewriting(true) }] : []),
              { label: "Delete film", icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleting(true) },
            ]}
          />
        </header>

        <div className="grid gap-5 lg:grid-cols-[1fr_330px]">
          <div className={clsx("grid min-h-56 place-items-center overflow-hidden rounded-2xl border border-line bg-black", film.settings.aspect === "16:9" ? "aspect-video" : "h-[62dvh]")}>
            {shown ? (
              <video key={shown.id} src={mediaUrl(shown.id)} controls playsInline className="h-full max-h-[70dvh] w-full" />
            ) : (
              <div className="p-8 text-center text-white/75">
                <Clapperboard size={28} className="mx-auto mb-3" />
                {film.status === "writing" ? <p className="shimmer">Writing your story and planning the shots</p> : film.status === "making" ? <p className="shimmer">Filming the first pass</p> : <p>Your film will play here. Read through the storyboard, then start filming.</p>}
              </div>
            )}
          </div>
          <Stages view={view} />
        </div>
        {shown && !final && <p className="mt-2 text-sm text-ink-2">{shown.part === "preview" ? "First pass, before voices, sound and finishing." : "Assembled, before finishing."} {shown.width && `${qualityName(shown.width, shown.height!)}, ${shown.width} × ${shown.height}.`}</p>}
        {final && <p className="mt-2 text-sm text-ink-2">Finished in {qualityName(final.width!, final.height!)} ({final.width} × {final.height}), {clock(final.duration)}.</p>}
        {bigger && (
          <Card className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">Happy with it?</p>
              <p className="text-sm text-ink-2">The scenes, voices and lip sync stay exactly as they are. Only the picture gets sharper.</p>
            </div>
            <Button busy={busy === "upscale"} onClick={async () => { await run("upscale", { action: "upscale", output: bigger }); setVersion((v) => v + 1); }}><Sparkles size={16} /> Upscale to {bigger}</Button>
          </Card>
        )}

        {film.error && (
          <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ember/40 bg-ember-soft px-4 py-3">
            <p className="min-w-0 flex-1">{film.error}</p>
            <Button busy={busy === "start"} onClick={() => run("start", { action: "start" })}>Try again</Button>
          </div>
        )}
        {film.notes.length > 0 && <ul className="mt-4 space-y-1 text-sm text-ink-2">{film.notes.map((n) => <li key={n}>{n}</li>)}</ul>}

        {film.story && (film.status === "review" || film.status === "paused") && !film.error && (
          <Card className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">{waiting ? "The first pass is ready to check" : film.status === "review" ? "Read the storyboard, change anything, then film it" : "Paused"}</p>
              <p className="text-sm text-ink-2">
                {pieces.length ? <>{credits.left > 0 ? <>{waiting || film.status === "paused" ? "Finishing it" : "Making it"} uses about <Credits n={credits.left} />. </> : null}You have {view.plan.limit === null ? "no limit" : `${filmCredits(view.plan).toLocaleString()} left`}.{view.plan.limits.some((l) => l.id === "session" && credits.left > l.limit - l.used) && " It will pause when it reaches your 5-hour limit, and you can carry on once that resets."}</> : `Films need ${view.missing.join(" and ")} to be connected.`}
              </p>
            </div>
            <Button busy={busy === "start"} disabled={!pieces.length || !saved} onClick={() => run("start", { action: "start" })}><Film size={16} /> {waiting ? "Finish the film" : film.status === "review" ? "Start filming" : "Carry on"}</Button>
          </Card>
        )}

        {film.story && <Storyboard key={version} view={view} onState={setSaved} take={take} redo={(part) => run(part, { action: "redo", part })} busy={busy} />}
      </div>

      <ConfirmDialog
        open={deleting} onClose={() => setDeleting(false)} title="Delete this film?" action="Delete" body={<p>Its scenes, voices and storyboard will be deleted. A finished film stays in My Creations.</p>}
        onConfirm={async () => {
          try {
            await api(`/api/films/${film.id}`, { method: "DELETE" });
            goTo("/video");
          } catch (e) {
            store.getState().fail(e);
          }
        }}
      />
      <ConfirmDialog open={rewriting} onClose={() => setRewriting(false)} title="Write a new storyboard?" action="Start over" body={<p>The current storyboard and everything filmed for it will be deleted. Credits already used don’t come back.</p>} onConfirm={async () => void (await act({ action: "rewrite" }))} />
      {final && <ExportDialog open={exporting} onClose={() => setExporting(false)} film={final} title={film.title} aspect={film.settings.aspect} />}
      <KeepCast open={keeping} onClose={() => setKeeping(false)} seriesId={film.series_id} keep={async (seriesId) => {
        const ok = await act({ action: "keep_cast", seriesId });
        if (ok) setVersion((v) => v + 1);
        return ok;
      }} />
    </div>
  );
}

/** The ten real steps. Each one is counted from pieces that exist, never from a timer. */
function Stages({ view }: { view: View }) {
  const { film, parts, pieces } = view;
  const ready = new Set(parts.filter((p) => p.status === "ready").map((p) => p.part));
  const running = parts.filter((p) => p.status === "running" || p.status === "queued");
  return (
    <ol className="rounded-2xl border border-line bg-raised p-4" aria-label="Progress">
      {STAGES.map(([id, label], i) => {
        const mine = pieces.filter((p) => p.stage === id);
        const wrote = id === "story" || id === "storyboard";
        const finished = film.status === "ready";
        const done = wrote ? Boolean(film.story) : finished || (mine.length > 0 && mine.every((p) => ready.has(p.part)));
        const now = !done && (wrote ? film.status === "writing" && (film.stage === id || (id === "story" && film.stage !== "storyboard")) : film.status === "making" && mine.some((p) => running.some((r) => r.part === p.part)));
        const skip = !wrote && pieces.length > 0 && mine.length === 0;
        const count = mine.filter((p) => ready.has(p.part)).length;
        return (
          <li key={id} className={clsx("flex items-center gap-3 py-1.5", !done && !now && "text-ink-3")} aria-current={now ? "step" : undefined}>
            <span className={clsx("grid size-6 shrink-0 place-items-center rounded-full text-xs", done && !skip ? "nova" : "border border-line-strong", now && "border-accent text-accent")}>
              {done && !skip ? <Check size={13} /> : now ? <LoaderCircle size={13} className="animate-spin" /> : i + 1}
            </span>
            <span className={clsx("flex-1 text-[15px]", now && "font-medium text-ink")}>{label}</span>
            <span className="text-sm tabular-nums">{skip ? "Not needed" : !wrote && mine.length > 1 && !done ? `${count} of ${mine.length}` : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

const SHOTS = ["Wide shot", "Medium shot", "Close-up", "Extreme close-up", "Over the shoulder", "Low angle", "High angle", "Two-shot", "Point of view"];
const MOVES = ["Static", "Slow push in", "Pull back", "Pan left", "Pan right", "Tracking shot", "Handheld", "Crane up", "Orbit"];
const NEXT = { cut: "Straight cut", dissolve: "Dissolve", black: "Fade through black" };

function Storyboard({ view, take, redo, busy, onState }: { view: View; onState: (saved: boolean) => void; take: (v: View) => void; redo: (part: string) => void; busy: string }) {
  const store = useAppStore();
  const { film, parts, pieces } = view;
  const [draft, setDraft] = useState({ story: film.story!, settings: film.settings });
  const { story, settings } = draft;
  const { cast } = useCast();
  const locked = film.status === "making" || film.status === "writing";
  const setStory = (change: Partial<Story>) => setDraft((d) => ({ ...d, story: { ...d.story, ...change } }));
  const setScene = (id: string, change: Partial<Scene>) => setDraft((d) => ({ ...d, story: { ...d.story, scenes: d.story.scenes.map((s) => (s.id === id ? { ...s, ...change } : s)) } }));
  const setSettings = (change: Partial<FilmSettings>) => setDraft((d) => ({ ...d, settings: { ...d.settings, ...change } }));
  const whole = story.title.trim() && story.characters.every((c) => c.name.trim() && c.appearance.trim()) && story.places.every((p) => p.description.trim()) && story.scenes.every((s) => s.lines.every((l) => l.text.trim()));
  const state = useAutosave(
    draft,
    async (d) => {
      if (!whole) throw new Error("unfinished");
      try {
        take(await api<View>(`/api/films/${film.id}`, { method: "PATCH", body: d }));
      } catch (e) {
        store.getState().fail(e);
        throw e;
      }
    },
    !locked,
  );
  const settled = Boolean(whole) && state === "saved";
  useEffect(() => onState(settled), [settled, onState]);
  const total = story.scenes.reduce((n, s) => n + s.seconds, 0);
  const at = (part: string) => parts.findLast((p) => p.part === part);
  const next = (prefix: string, taken: string[]) => {
    for (let i = 1; ; i++) if (!taken.includes(`${prefix}${i}`)) return `${prefix}${i}`;
  };
  return (
    <section className="mt-10">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Storyboard</h2>
        <p role="status" className="text-sm text-ink-2">
          {locked ? "Pause the film to make changes" : !whole ? "Fill in the empty boxes to save" : state === "saving" ? "Saving…" : state === "error" ? "Not saved" : `${story.scenes.length} scenes, ${clock(total)}. Changes save by themselves.`}
        </p>
      </div>
      <fieldset disabled={locked} className="space-y-5">
        <Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Title">{(p) => <input {...p} className="field" maxLength={120} value={story.title} onChange={(e) => setStory({ title: e.target.value })} />}</Field>
            <Field label="Music">{(p) => <input {...p} className="field" maxLength={400} value={story.music} onChange={(e) => setStory({ music: e.target.value })} />}</Field>
            <Field label="Light and mood for every scene">{(p) => <textarea {...p} className="field min-h-20" maxLength={600} value={story.look} onChange={(e) => setStory({ look: e.target.value })} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Look">{(p) => <select {...p} className="field" value={settings.style} onChange={(e) => setSettings({ style: e.target.value })}>{Object.entries(FILM_STYLES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select>}</Field>
              <Field label="Finished in">{(p) => <select {...p} className="field" value={settings.output} onChange={(e) => setSettings({ output: e.target.value as FilmSettings["output"] })}>{[...new Set([...view.outputs, settings.output])].map((o) => <option key={o}>{o}</option>)}</select>}</Field>
              <Field label="Frame rate">{(p) => <select {...p} className="field" value={settings.fps} onChange={(e) => setSettings({ fps: +e.target.value as 24 })}>{[24, 30, 60].map((f) => <option key={f} value={f}>{f} a second</option>)}</select>}</Field>
              <Switch label="Subtitles" checked={settings.subtitles} onChange={(subtitles) => setSettings({ subtitles })} />
            </div>
          </div>
        </Card>

        <h3 className="font-display pt-3 text-lg font-semibold">Cast</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {story.characters.map((c) => {
            const set = (change: Partial<Story["characters"][number]>) => setStory({ characters: story.characters.map((x) => (x.id === c.id ? { ...x, ...change } : x)) });
            const look = at(`character:${c.id}`);
            const picture = c.lookId ?? (look?.status === "ready" ? look.id : null);
            return (
              <Card key={c.id} className="flex gap-4">
                <div className="w-24 shrink-0">
                  <div className="sky grid aspect-[3/4] place-items-center overflow-hidden rounded-xl border border-line text-center text-xs text-ink-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {picture ? <img src={mediaUrl(picture)} alt={c.name} className="h-full w-full object-cover" /> : look?.status === "running" ? "Drawing" : "No picture yet"}
                  </div>
                  {look?.status === "ready" && !c.lookId && <Button variant="ghost" size="sm" className="mt-1 w-full" busy={busy === look.part} onClick={() => redo(look.part)}>Redraw</Button>}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex gap-2">
                    <input aria-label="Character name" className="field" maxLength={60} value={c.name} onChange={(e) => set({ name: e.target.value })} />
                    <VoiceButton label={`${c.name}’s voice`} value={c.voice} cast={cast} onChange={(voice: VoiceChoice) => set({ voice, savedId: undefined })} />
                  </div>
                  <textarea aria-label={`What ${c.name} looks like`} className="field min-h-24 text-sm" maxLength={1000} value={c.appearance} onChange={(e) => set({ appearance: e.target.value })} />
                </div>
              </Card>
            );
          })}
          {story.scenes.some((s) => s.lines.some((l) => l.speaker === NARRATOR)) && (
            <Card className="flex items-center justify-between gap-4">
              <div><p className="font-medium">Narrator</p><p className="text-sm text-ink-2">Heard, never seen.</p></div>
              <VoiceButton label="Narrator’s voice" value={story.narrator.voice} cast={cast} onChange={(voice) => setStory({ narrator: { ...story.narrator, voice, savedId: undefined } })} />
            </Card>
          )}
        </div>

        <h3 className="font-display pt-3 text-lg font-semibold">Places</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {story.places.map((p) => (
            <Field key={p.id} label={p.name}>{(f) => <textarea {...f} className="field min-h-20 text-sm" maxLength={800} value={p.description} onChange={(e) => setStory({ places: story.places.map((x) => (x.id === p.id ? { ...x, description: e.target.value } : x)) })} />}</Field>
          ))}
        </div>

        <h3 className="font-display pt-3 text-lg font-semibold">Scenes</h3>
        <ol className="space-y-4">
          {story.scenes.map((s, i) => (
            <SceneCard
              key={s.id} scene={s} index={i} story={story} settings={settings} piece={at(`scene:${s.id}`)} frame={at(`frame:${s.id}`)} lips={at(`lips:${s.id}`)} cost={pieces.find((p) => p.part === `scene:${s.id}`)?.credits ?? 0} busy={busy} redo={redo}
              set={(change) => setScene(s.id, change)}
              addLine={() => setScene(s.id, { lines: [...s.lines, { id: next("l", story.scenes.flatMap((x) => x.lines.map((l) => l.id))), speaker: s.characters[0] ?? NARRATOR, text: "", emotion: "", pause: 0.3 }] })}
              remove={story.scenes.length > 1 ? () => setStory({ scenes: story.scenes.filter((x) => x.id !== s.id) }) : undefined}
              move={(by) => {
                const scenes = [...story.scenes];
                const [x] = scenes.splice(i, 1);
                scenes.splice(i + by, 0, x);
                setStory({ scenes });
              }}
            />
          ))}
        </ol>
        {story.scenes.length < 60 && (
          <Button variant="secondary" onClick={() => setStory({ scenes: [...story.scenes, { ...story.scenes.at(-1)!, id: next("s", story.scenes.map((s) => s.id)), title: "New scene", action: "", lines: [], seconds: 5 }] })}>
            <Plus size={16} /> Add a scene
          </Button>
        )}
      </fieldset>
    </section>
  );
}

function SceneCard({ scene: s, index, story, settings, piece, frame, lips, cost, set, addLine, remove, move, redo, busy }: {
  scene: Scene; index: number; story: Story; settings: FilmSettings; piece?: Part; frame?: Part; lips?: Part; cost: number; busy: string;
  set: (c: Partial<Scene>) => void; addLine: () => void; remove?: () => void; move: (by: number) => void; redo: (part: string) => void;
}) {
  const [more, setMore] = useState(false);
  const clip = lips?.status === "ready" ? lips : piece?.status === "ready" ? piece : null;
  const tight = speechSeconds(s.lines) + 0.5 > s.seconds;
  const options = (list: string[], value: string) => (value && !list.includes(value) ? [value, ...list] : list);
  const onScreen = s.lines.find((l) => l.speaker !== NARRATOR)?.speaker;
  return (
    <li>
      <Card className="grid gap-4 md:grid-cols-[280px_1fr]">
        <div>
          <div className={clsx("sky grid place-items-center overflow-hidden rounded-xl border border-line bg-bg", settings.aspect === "9:16" ? "mx-auto aspect-[9/16] max-h-80" : settings.aspect === "1:1" ? "aspect-square" : "aspect-video")}>
            {clip ? (
              <video key={clip.id} src={`${mediaUrl(clip.id)}#t=0.1`} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" />
            ) : frame?.status === "ready" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl(frame.id)} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className={clsx("px-4 text-center text-sm text-ink-3", piece && piece.status !== "failed" && "shimmer")}>{piece?.status === "failed" ? piece.error : piece ? "Filming" : "Not filmed yet"}</span>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Button variant="secondary" size="sm" disabled={!piece || piece.status === "running" || piece.status === "queued"} busy={busy === `scene:${s.id}`} onClick={() => redo(`scene:${s.id}`)}>
              <RefreshCw size={14} /> Regenerate scene {piece && cost > 0 && <Credits n={cost} />}
            </Button>
            <span className="flex">
              <IconButton label="Move scene up" disabled={index === 0} onClick={() => move(-1)}>↑</IconButton>
              <IconButton label="Move scene down" disabled={index === story.scenes.length - 1} onClick={() => move(1)}>↓</IconButton>
              {remove && <IconButton label="Delete scene" onClick={remove}><Trash2 size={15} /></IconButton>}
            </span>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-3">
            <span className="font-display text-lg font-semibold text-ink-3 tabular-nums">{index + 1}</span>
            <input aria-label={`Scene ${index + 1} title`} className="field font-medium" maxLength={120} value={s.title} onChange={(e) => set({ title: e.target.value })} />
            <label className="flex shrink-0 items-center gap-2 text-sm"><input type="number" aria-label={`Scene ${index + 1} length in seconds`} className="field w-18" min={3} max={15} value={s.seconds} onChange={(e) => set({ seconds: Math.min(15, Math.max(3, +e.target.value || 3)) })} /> sec</label>
          </div>
          {tight && <p className="text-sm text-ember">These lines need about {Math.ceil(speechSeconds(s.lines) + 0.5)} seconds. The scene will hold its last frame until they finish.</p>}
          <textarea aria-label={`What happens in scene ${index + 1}`} className="field min-h-20" maxLength={900} placeholder="What happens" value={s.action} onChange={(e) => set({ action: e.target.value })} />
          <div className="space-y-2">
            {s.lines.map((l) => {
              const change = (c: Partial<Scene["lines"][number]>) => set({ lines: s.lines.map((x) => (x.id === l.id ? { ...x, ...c } : x)) });
              return (
                <div key={l.id} className="flex flex-wrap items-start gap-2 rounded-xl border border-line p-2 sm:flex-nowrap">
                  <select aria-label="Speaker" className="field w-32 shrink-0" value={l.speaker} onChange={(e) => change({ speaker: e.target.value })}>
                    <option value={NARRATOR}>Narrator</option>
                    {story.characters.map((c) => <option key={c.id} value={c.id} disabled={Boolean(onScreen && onScreen !== c.id && l.speaker !== onScreen)}>{c.name}</option>)}
                  </select>
                  <textarea aria-label="Line" rows={1} className="field min-w-0 flex-1 [field-sizing:content]" maxLength={400} value={l.text} onChange={(e) => change({ text: e.target.value })} />
                  <select aria-label="Emotion" className="field w-30 shrink-0 capitalize" value={l.emotion} onChange={(e) => change({ emotion: e.target.value as never })}>
                    <option value="">Natural</option>
                    {EMOTIONS.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                  <IconButton label="Delete line" onClick={() => set({ lines: s.lines.filter((x) => x.id !== l.id) })}><Trash2 size={15} /></IconButton>
                </div>
              );
            })}
            <div className="flex gap-2">
              {s.lines.length < 5 && <Button variant="ghost" size="sm" onClick={addLine}><Plus size={14} /> Add a line</Button>}
              <Button variant="ghost" size="sm" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Hide camera and light" : "Camera, light and sound"}</Button>
            </div>
          </div>
          {more && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Shot">{(p) => <select {...p} className="field" value={s.shot} onChange={(e) => set({ shot: e.target.value })}><option value="">Any</option>{options(SHOTS, s.shot).map((x) => <option key={x}>{x}</option>)}</select>}</Field>
              <Field label="Camera movement">{(p) => <select {...p} className="field" value={s.move} onChange={(e) => set({ move: e.target.value })}><option value="">Any</option>{options(MOVES, s.move).map((x) => <option key={x}>{x}</option>)}</select>}</Field>
              <Field label="Place">{(p) => <select {...p} className="field" value={s.place} onChange={(e) => set({ place: e.target.value })}><option value="">Not set</option>{story.places.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
              <Field label="Into the next scene">{(p) => <select {...p} className="field" value={s.next} onChange={(e) => set({ next: e.target.value as never })}>{Object.entries(NEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
              <Field label="Where everyone stands">{(p) => <input {...p} className="field" maxLength={400} value={s.positions} onChange={(e) => set({ positions: e.target.value })} />}</Field>
              <Field label="Expressions">{(p) => <input {...p} className="field" maxLength={300} value={s.expressions} onChange={(e) => set({ expressions: e.target.value })} />}</Field>
              <Field label="Light">{(p) => <input {...p} className="field" maxLength={200} value={s.lighting} onChange={(e) => set({ lighting: e.target.value })} />}</Field>
              <Field label="Sound effects">{(p) => <input {...p} className="field" maxLength={250} value={s.sounds} onChange={(e) => set({ sounds: e.target.value })} />}</Field>
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-sm font-medium">Who’s in it</p>
                <div className="flex flex-wrap gap-3 text-sm">
                  {story.characters.map((c) => <label key={c.id} className="flex items-center gap-2"><input type="checkbox" checked={s.characters.includes(c.id)} disabled={!s.characters.includes(c.id) && s.characters.length >= 4} onChange={(e) => set({ characters: e.target.checked ? [...s.characters, c.id] : s.characters.filter((x) => x !== c.id) })} /> {c.name}</label>)}
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>
    </li>
  );
}

/** Shapes and sizes that this file can really be exported in. Nothing larger than what was made is offered. */
export function ExportDialog({ open, onClose, film, title, aspect }: { open: boolean; onClose: () => void; film: { id: string; width: number | null; height: number | null; duration: number | null }; title: string; aspect: string }) {
  const store = useAppStore();
  const [shape, setShape] = useState(aspect);
  const [height, setHeight] = useState(0);
  const [fps, setFps] = useState(0);
  const [fit, setFit] = useState("cover");
  const [job, setJob] = useState<Creation | null>(null);
  const short = Math.min(film.width ?? 0, film.height ?? 0);
  const sizes = useMemo(() => [480, 720, 1080, 1440, 2160].filter((h) => Math.min(...FRAME[shape as "16:9"][h]) <= short * 1.05), [shape, short]);
  const size = sizes.includes(height) ? height : sizes.at(-1);
  const same = shape === aspect && size === sizes.at(-1) && !fps;
  const jobId = job && (job.status === "queued" || job.status === "running") ? job.id : null;
  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(() => void api<{ creations: Creation[] }>(`/api/creations?ids=${jobId}`).then((r) => r.creations[0] && setJob(r.creations[0]), () => {}), 2000);
    return () => clearInterval(timer);
  }, [jobId]);
  const go = async () => {
    try {
      const r = await api<{ creations: Creation[] }>("/api/render", { method: "POST", body: { do: "reshape", id: film.id, title: `${title} (${shape})`, aspect: shape, height: size, fps: fps || undefined, fit } });
      setJob(r.creations[0]);
    } catch (e) {
      store.getState().fail(e);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Export">
      <div className="space-y-4">
        <Field label="Shape">{(p) => <select {...p} className="field" value={shape} onChange={(e) => (setShape(e.target.value), setJob(null))}><option value="16:9">Wide, 16:9 (YouTube)</option><option value="9:16">Tall, 9:16 (TikTok, Shorts, Reels)</option><option value="1:1">Square, 1:1</option></select>}</Field>
        {shape !== aspect && <Field label="Fit">{(p) => <select {...p} className="field" value={fit} onChange={(e) => (setFit(e.target.value), setJob(null))}><option value="cover">Fill the frame, cropping the edges</option><option value="contain">Show everything, with black bars</option></select>}</Field>}
        <Field label="Size" hint="Up to the size this film was really made in.">{(p) => <select {...p} className="field" value={size} onChange={(e) => (setHeight(+e.target.value), setJob(null))}>{sizes.map((h) => <option key={h} value={h}>{h === 2160 ? "4K" : `${h}p`} ({FRAME[shape as "16:9"][h].join(" × ")})</option>)}</select>}</Field>
        <Field label="Frame rate">{(p) => <select {...p} className="field" value={fps} onChange={(e) => (setFps(+e.target.value), setJob(null))}><option value={0}>As made</option>{[24, 30, 60].map((f) => <option key={f} value={f}>{f} a second</option>)}</select>}</Field>
        {job?.status === "failed" && <p role="alert" className="text-sm text-ember">{job.error}</p>}
        {same ? (
          <a href={downloadUrl(film.id)} className={clsx(buttonClass(), "w-full")}><Download size={16} /> Download MP4</a>
        ) : job?.status === "ready" ? (
          <a href={downloadUrl(job.id)} className={clsx(buttonClass(), "w-full")}><Download size={16} /> Download MP4</a>
        ) : (
          <Button className="w-full" busy={Boolean(jobId)} disabled={!size} onClick={go}>{jobId ? "Preparing the file…" : "Prepare this version"}</Button>
        )}
      </div>
    </Dialog>
  );
}

function KeepCast({ open, onClose, seriesId, keep }: { open: boolean; onClose: () => void; seriesId: string | null; keep: (id: string) => Promise<boolean> }) {
  const store = useAppStore();
  const { cast } = useCast();
  const [picked, setPicked] = useState(seriesId ?? "");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title="Keep this cast">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const id = picked || (await api<{ series: { id: string } }>("/api/series", { method: "POST", body: { name } })).series.id;
            if (await keep(id)) {
              store.getState().toast("Saved. Pick this series when you make the next episode.");
              onClose();
            }
          } catch (error) {
            store.getState().fail(error);
          }
          setBusy(false);
        }}
      >
        <p className="text-ink-2">Everyone’s look and exact voice are saved, so the next episode uses the same ones.</p>
        <Field label="Series">{(p) => <select {...p} className="field" value={picked} onChange={(e) => setPicked(e.target.value)}><option value="">New series</option>{cast?.series.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}</Field>
        {!picked && <Field label="Series name">{(p) => <input {...p} className="field" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>}
        <Button type="submit" busy={busy} className="w-full">Save cast</Button>
      </form>
    </Dialog>
  );
}
