"use client";

import { Plus, Scissors, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Switch } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { mediaUrl, useCreation, useCreations, useGenerate } from "@/lib/creations";
import { FILM_LENGTHS, FILM_STYLES, type FilmSettings } from "@/lib/film";
import { fullDate } from "@/lib/format";
import { filmCredits, RANK_NAMES } from "@/lib/plans";
import type { Creation, MediaTask } from "@/lib/types";
import { goTo, useApp, useAppStore } from "@/store/app";
import { AssetPicker, Card, costFor, Credits, Empty, FileSlot, GenerateButton, ImprovePrompt, ModelPicker, NotSetUp, Page, Tabs, useMediaSettings, useTask } from "./controls";
import { CreationDialog, Mosaic } from "./media";
import { useCast } from "./voices";

type Tab = "film" | "clip" | "enhance" | "edits";
const CLIP: MediaTask[] = ["text_to_video", "image_to_video", "reference_to_video"];
const ENHANCE: { id: MediaTask; label: string; hint: string }[] = [
  { id: "upscale_video", label: "Upscale", hint: "Rebuilds the video at a larger size. The finished size is measured, never assumed." },
  { id: "lipsync", label: "Lip sync", hint: "Makes the person on screen say your recording. Works best with one face in view." },
  { id: "edit_video", label: "Change it", hint: "Describe what should be different: the setting, the weather, the clothes." },
  { id: "motion", label: "Copy a movement", hint: "Your character performs the movement from another video." },
  { id: "remove_video_background", label: "Remove background", hint: "Cuts the subject out of every frame." },
];

export function VideoStudio({ query }: { query: Record<string, string | undefined> }) {
  const wanted = query.tool as MediaTask | undefined;
  const [tab, setTab] = useState<Tab>(wanted && CLIP.includes(wanted) ? "clip" : wanted ? "enhance" : query.tab === "clip" || query.tab === "edits" ? query.tab : "film");
  const [source, setSource] = useState<Creation | null>(null);
  useCreation(query.from, setSource);
  const library = useCreations({ kind: ["video"] });
  const [open, setOpen] = useState<Creation | null>(null);
  const made = (l: Creation[] | null) => l && library.add(l);
  return (
    <Page title="Video Studio" wide actions={<Button variant="secondary" onClick={() => goTo("/video/edit/new")}><Scissors size={16} /> New edit</Button>}>
      <Tabs label="Video tools" value={tab} onChange={setTab} items={[{ id: "film", label: "Film maker" }, { id: "clip", label: "Single clip" }, { id: "enhance", label: "Improve a video" }, { id: "edits", label: "My edits" }]} />
      {tab === "film" && <FilmMaker />}
      {tab === "clip" && <Clip start={wanted} source={source} onMade={made} />}
      {tab === "enhance" && <Enhance start={wanted} source={source} setSource={setSource} onMade={made} />}
      {tab === "edits" && <Edits />}
      {(tab === "clip" || tab === "enhance") && (
        <div className="mt-8">
          {library.items?.length ? <Mosaic items={library.items} onOpen={setOpen} /> : library.items && <Empty title="Your videos will appear here" />}
          {library.more && <Button variant="secondary" className="mx-auto mt-3 block" onClick={library.loadMore}>Show more</Button>}
        </div>
      )}
      <CreationDialog creation={open && (library.items?.find((c) => c.id === open.id) ?? null)} onClose={() => setOpen(null)} onChange={library.patch} onDelete={library.drop} />
    </Page>
  );
}

interface Offer { ready: boolean; missing?: string[]; credits: number; outputs: string[]; locked: { size: string; rank: number }[]; firstPass: string; uses: Record<string, string | null>; consistency: string }
interface FilmCard { id: string; title: string; status: string; cover: string | null; created_at: string; settings: FilmSettings }
export const lengthName = (s: number) => (s < 60 ? `${s} seconds` : s === 90 ? "90 seconds" : `${s / 60} minute${s === 60 ? "" : "s"}`);
const STATUS: Record<string, string> = { writing: "Writing the story", review: "Storyboard ready", making: "Being made", paused: "Paused", ready: "Finished" };

function FilmMaker() {
  const store = useAppStore();
  const plan = useApp((s) => s.plan);
  const { cast } = useCast();
  const [idea, setIdea] = useState("");
  const [seriesId, setSeries] = useState("");
  const topped = useRef(false);
  const [s, setS] = useState<FilmSettings>({ seconds: plan.rank ? 90 : 15, aspect: "16:9", style: "cinematic", output: "480p", fps: 24, music: true, sounds: true, subtitles: false, pause: false });
  const [offer, setOffer] = useState<Offer | null>(null);
  const [films, setFilms] = useState<FilmCard[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (p: Partial<FilmSettings>) => setS((x) => ({ ...x, ...p }));
  useEffect(() => {
    api<{ films: FilmCard[] }>("/api/films").then((r) => setFilms(r.films), () => setFilms([]));
    const carried = sessionStorage.getItem("studio-idea");
    if (carried) {
      sessionStorage.removeItem("studio-idea");
      // Carried over from the home page.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIdea(carried);
    }
  }, []);
  const key = JSON.stringify(s);
  useEffect(() => {
    let old = false;
    api<{ offer: Offer }>("/api/films", { method: "POST", body: { idea: "", settings: JSON.parse(key), estimate: true } }).then(
      (r) => {
        if (old) return;
        setOffer(r.offer);
        setError("");
        const first = plan.owner && !topped.current;
        if (r.offer.ready) topped.current = true;
        // The owner starts at the best size there is. Everyone else starts at the lightest.
        if (r.offer.ready && (first || !r.offer.outputs.includes(JSON.parse(key).output))) change({ output: r.offer.outputs.at(-1) as FilmSettings["output"] });
      },
      (e) => !old && setError(messageOf(e)),
    );
    return () => {
      old = true;
    };
  }, [key, plan.owner]);
  const left = filmCredits(plan);
  const short = offer?.ready && offer.credits > left;
  const start = async () => {
    setBusy(true);
    try {
      const { film } = await api<{ film: { id: string } }>("/api/films", { method: "POST", body: { idea, settings: s, seriesId: seriesId || null } });
      goTo(`/video/film/${film.id}`);
    } catch (e) {
      store.getState().fail(e);
      setBusy(false);
    }
  };
  if (offer && !offer.ready) return <NotSetUp what={`The film maker needs ${offer.missing!.join(" and ")}. It`} />;
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Card className="flex flex-col">
          <label htmlFor="idea" className="font-display text-xl font-semibold">What’s the story?</label>
          <p className="mt-1 text-ink-2">An idea, a plot or a finished script. You’ll see the storyboard before anything is filmed.</p>
          <textarea
            id="idea" className="field mt-4 min-h-52 flex-1" maxLength={20_000} value={idea} onChange={(e) => setIdea(e.target.value)}
            placeholder="Maya runs a small bakery. One morning there’s a door in the back wall that wasn’t there yesterday. Her friend Theo swears it has always been there."
          />
          {cast && cast.series.length > 0 && (
            <div className="mt-4">
              <Field label="Series" hint="Brings back the same characters and voices.">
                {(p) => (
                  <select {...p} className="field" value={seriesId} onChange={(e) => setSeries(e.target.value)}>
                    <option value="">Not part of a series</option>
                    {cast.series.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} ({cast.characters.filter((c) => c.series_id === x.id).length} characters)
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
          )}
        </Card>
        <Card className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Length">
              {(p) => (
                <select {...p} className="field" value={s.seconds} onChange={(e) => change({ seconds: +e.target.value })}>
                  {FILM_LENGTHS.map((n) => <option key={n} value={n}>{lengthName(n)}</option>)}
                </select>
              )}
            </Field>
            <Field label="Shape">
              {(p) => (
                <select {...p} className="field" value={s.aspect} onChange={(e) => change({ aspect: e.target.value as FilmSettings["aspect"] })}>
                  <option value="16:9">Wide, 16:9</option>
                  <option value="9:16">Shorts and Reels, 9:16</option>
                  <option value="1:1">Square, 1:1</option>
                </select>
              )}
            </Field>
            <Field label="Look">
              {(p) => (
                <select {...p} className="field" value={s.style} onChange={(e) => change({ style: e.target.value })}>
                  {Object.entries(FILM_STYLES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="Finished in">
              {(p) => (
                <select
                  {...p} className="field" value={s.output}
                  onChange={(e) => {
                    const lock = offer?.locked.find((l) => l.size === e.target.value);
                    if (lock) store.getState().set({ upgrade: { what: `Finishing in ${lock.size}`, gain: "Your film is upscaled to this size at the end.", rank: lock.rank } });
                    else change({ output: e.target.value as FilmSettings["output"] });
                  }}
                >
                  {(offer?.outputs ?? [s.output]).map((o) => <option key={o}>{o}</option>)}
                  {offer?.locked.map((l) => <option key={l.size} value={l.size}>{l.size} ({RANK_NAMES[l.rank]})</option>)}
                </select>
              )}
            </Field>
          </div>
          <div className="divide-y divide-line">
            <Switch label="Music" checked={s.music} onChange={(music) => change({ music })} />
            <Switch label="Sound effects" checked={s.sounds} onChange={(sounds) => change({ sounds })} />
            <Switch label="Subtitles" checked={s.subtitles} onChange={(subtitles) => change({ subtitles })} />
            <Switch label="Check the first pass" description="Stops after the draft scenes so you can approve them." checked={s.pause} onChange={(pause) => change({ pause })} />
          </div>
          {offer?.ready && (
            <details className="text-sm text-ink-2">
              <summary className="hover:text-ink">What this uses</summary>
              <dl className="mt-2 space-y-1">
                {Object.entries(offer.uses).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4"><dt className="text-ink-3">{k}</dt><dd className="text-right">{v ?? "Not on this plan or not connected"}</dd></div>
                ))}
              </dl>
              <p className="mt-2">Scenes are drafted in {offer.firstPass}. {offer.consistency === "words" ? "On this plan, characters are kept alike by description only." : "Characters are kept alike with reference pictures."}</p>
            </details>
          )}
          {error && <p role="alert" className="text-sm text-ember">{error}</p>}
          {short && <p className="rounded-xl bg-accent-soft p-3 text-sm">A film this long usually takes about {offer.credits.toLocaleString()} credits and you have {Math.max(0, left).toLocaleString()}. You can still write the storyboard, or pick a shorter length.</p>}
          <Button className="w-full" busy={busy} disabled={idea.trim().length < 3 || !offer} onClick={start}>
            {busy ? "Starting…" : "Write the storyboard"}
          </Button>
          {offer?.ready && <p className="text-center text-sm text-ink-3">About <Credits n={offer.credits} /> for the whole film. You approve the exact amount after the storyboard.</p>}
        </Card>
      </div>
      {films && films.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display mb-3 text-lg font-semibold">Your films</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {films.map((f) => (
              <a key={f.id} href={`/video/film/${f.id}`} onClick={(e) => (e.preventDefault(), goTo(`/video/film/${f.id}`))} className="group overflow-hidden rounded-xl border border-line bg-raised hover:border-accent">
                <div className="sky grid aspect-video place-items-center bg-bg">
                  {f.cover ? <video src={`${mediaUrl(f.cover)}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <span className="text-sm text-ink-3">{STATUS[f.status]}</span>}
                </div>
                <div className="p-3">
                  <p className="truncate font-medium">{f.title || "Untitled film"}</p>
                  <p className="text-sm text-ink-3">{STATUS[f.status]}, {lengthName(f.settings.seconds)}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

const MOVES = ["Static", "Slow push in", "Pull back", "Pan left", "Pan right", "Orbit", "Crane up", "Handheld", "Tracking shot"];

function Clip({ start, source, onMade }: { start?: MediaTask; source: Creation | null; onMade: (c: Creation[] | null) => void }) {
  const [mode, setMode] = useState<MediaTask>(start && CLIP.includes(start) ? start : "text_to_video");
  const [prompt, setPrompt] = useState("");
  const [picked, setFirst] = useState<Creation | null | undefined>(undefined);
  const first = picked === undefined ? source : picked;
  const [last, setLast] = useState<Creation | null>(null);
  const [people, setPeople] = useState<Creation[]>([]);
  const [picking, setPicking] = useState(false);
  const [move, setMove] = useState("");
  const [sound, setSound] = useState(true);
  const task = useTask(mode);
  const settings = useMediaSettings(task);
  const { generate, busy } = useGenerate();
  if (!task.connected) return <NotSetUp what="Video generation" />;
  const inputs = mode === "image_to_video" ? [first && { role: "image", id: first.id }, last && task.model!.options.end_frame && { role: "end", id: last.id }].filter(Boolean) : mode === "reference_to_video" ? people.map((c) => ({ role: "image", id: c.id })) : [];
  return (
    <Card>
      <div role="group" aria-label="Start from" className="mb-4 flex flex-wrap gap-1.5">
        {([["text_to_video", "From words"], ["image_to_video", "From a picture"], ["reference_to_video", "With my characters"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)} className={`h-9 rounded-lg px-3 text-[15px] ${mode === id ? "bg-accent-soft font-medium" : "text-ink-2 hover:text-ink"}`}>{label}</button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <div className="order-2 md:order-1">
          <textarea aria-label="Describe the shot" className="field min-h-32" maxLength={5000} placeholder="A lighthouse keeper climbs the last stairs as the storm breaks behind the glass" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <ModelPicker task={task} />
            {settings.controls}
            <select aria-label="Camera movement" className="h-9 rounded-lg border border-line bg-bg/60 px-2 text-sm" value={move} onChange={(e) => setMove(e.target.value)}>
              <option value="">Any camera move</option>
              {MOVES.map((m) => <option key={m}>{m}</option>)}
            </select>
            {task.model!.options.sound && <label className="flex h-9 items-center gap-2 px-1 text-sm"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> With sound</label>}
            <ImprovePrompt value={prompt} onChange={setPrompt} about="a video model, one continuous shot" />
          </div>
        </div>
        {mode === "image_to_video" && (
          <div className="order-1 grid grid-cols-2 gap-3 md:order-2 md:w-80">
            <FileSlot label="First frame" kinds={["image"]} value={first} onChange={setFirst} />
            {task.model!.options.end_frame && <FileSlot label="Last frame (optional)" kinds={["image"]} value={last} onChange={setLast} />}
          </div>
        )}
        {mode === "reference_to_video" && (
          <div className="order-1 md:order-2 md:w-72">
            <p className="mb-1.5 text-sm font-medium">Characters and places</p>
            <div className="grid grid-cols-3 gap-2">
              {people.map((c) => (
                <div key={c.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mediaUrl(c.id)} alt={c.title} className="aspect-square w-full rounded-lg object-cover" />
                  <button type="button" aria-label={`Remove ${c.title}`} onClick={() => setPeople((l) => l.filter((x) => x !== c))} className="absolute top-1 right-1 rounded-md bg-black/60 p-1 text-white"><X size={12} /></button>
                </div>
              ))}
              {people.length < (task.model!.options.max_images ?? 4) && <button type="button" aria-label="Add a character" onClick={() => setPicking(true)} className="grid aspect-square place-items-center rounded-lg border border-dashed border-line-strong text-ink-2 hover:text-ink"><Plus size={18} /></button>}
            </div>
            <AssetPicker open={picking} onClose={() => setPicking(false)} kinds={["image"]} many onPick={(l) => setPeople((p) => [...p, ...l].slice(0, task.model!.options.max_images ?? 4))} />
          </div>
        )}
      </div>
      <GenerateButton
        className="mt-4" task={task} busy={busy} cost={costFor(task.model, settings)} label="Make the clip" disabled={!prompt.trim() || (mode === "image_to_video" && !first) || (mode === "reference_to_video" && !people.length)}
        onClick={async () => onMade(await generate({ model: task.model!.id, task: mode, prompt: move ? `${prompt.trim()}\nCamera: ${move.toLowerCase()}.` : prompt, aspect: settings.aspect, resolution: settings.resolution, duration: settings.duration, sound: task.model!.options.sound ? sound : undefined, inputs, note: { title: prompt.trim().slice(0, 200) } }))}
      />
    </Card>
  );
}

function Enhance({ start, source, setSource, onMade }: { start?: MediaTask; source: Creation | null; setSource: (c: Creation | null) => void; onMade: (c: Creation[] | null) => void }) {
  const [kind, setKind] = useState<MediaTask>(start ?? "upscale_video");
  const [other, setOther] = useState<Creation | null>(null);
  const [prompt, setPrompt] = useState("");
  const task = useTask(kind);
  const settings = useMediaSettings(task);
  const { generate, busy } = useGenerate();
  const info = ENHANCE.find((e) => e.id === kind)!;
  const needsOther = kind === "lipsync" ? "audio" : kind === "motion" ? "image" : null;
  const video = source?.mime?.startsWith("video/") ? source : null;
  return (
    <Card>
      <div role="group" aria-label="What to do" className="mb-4 flex flex-wrap gap-1.5">
        {ENHANCE.map((e) => (
          <button key={e.id} type="button" aria-pressed={kind === e.id} onClick={() => (setKind(e.id), setOther(null))} className={`h-9 rounded-lg px-3 text-[15px] ${kind === e.id ? "bg-accent-soft font-medium" : "text-ink-2 hover:text-ink"}`}>{e.label}</button>
        ))}
      </div>
      {!task.connected ? (
        <NotSetUp what={info.label} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="grid gap-4">
            <FileSlot label={kind === "motion" ? "Video with the movement" : "Video"} kinds={["video"]} value={video} onChange={setSource} />
            {needsOther && <FileSlot label={needsOther === "audio" ? "What they say" : "Your character"} kinds={needsOther === "audio" ? ["audio"] : ["image"]} value={other} onChange={setOther} />}
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-ink-2">{info.hint}</p>
            {(kind === "edit_video" || kind === "motion") && <textarea aria-label="Describe it" className="field min-h-24" placeholder={kind === "motion" ? "Optional: the setting and mood" : "Make it a snowy evening"} value={prompt} onChange={(e) => setPrompt(e.target.value)} />}
            <div className="flex flex-wrap gap-1.5"><ModelPicker task={task} />{settings.controls}</div>
            <GenerateButton
              className="mt-auto" task={task} busy={busy} label={info.label} cost={costFor(task.model, { resolution: settings.resolution, seconds: video?.duration ?? undefined })} disabled={!video || Boolean(needsOther && !other) || (kind === "edit_video" && !prompt.trim())}
              onClick={async () => onMade(await generate({ model: task.model!.id, task: kind, prompt, resolution: settings.resolution, inputs: [{ role: "video", id: video!.id }, ...(other ? [{ role: needsOther, id: other.id }] : [])] }))}
            />
          </div>
        </div>
      )}
    </Card>
  );
}

function Edits() {
  const { items } = useCreations({ kind: ["edit"] });
  if (!items) return null;
  if (!items.length) return <Empty title="No edits yet">Cut clips together, add voices, music and text, then export. <Button className="mx-auto mt-5 block" onClick={() => goTo("/video/edit/new")}>Start an edit</Button></Empty>;
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
      {items.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => goTo(`/video/edit/${c.id}`)} className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-ink/4">
            <span className="truncate font-medium">{c.title || "Untitled edit"}</span>
            <span className="shrink-0 text-sm text-ink-3">{fullDate(c.updated_at)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
