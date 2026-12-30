"use client";

import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, ConfirmDialog, Dialog, Field, IconButton, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { copyText } from "@/lib/copy";
import { isBusy, mediaUrl, useAutosave, useCreation, useCreations, useGenerate } from "@/lib/creations";
import { creditCost, FEATURES } from "@/lib/plans";
import type { Character, Creation, MediaModelOption, Voice, Word } from "@/lib/types";
import { baseVoice, castVoices, EMOTIONS, fromProfile, type VoiceChoice, type VoiceProfile } from "@/lib/voices";
import { useWriter } from "@/lib/write";
import { goTo, useApp, useAppStore } from "@/store/app";
import { Card, costFor, Credits, Empty, FileSlot, GenerateButton, ModelPicker, NotSetUp, Page, Tabs, useMediaSettings, useTask } from "./controls";
import { clock, CreationDialog, Mosaic } from "./media";
import { choiceOf, PlayButton, Range, useCast, usePlayer, useSpeechModels, VoiceButton, VoiceControls, VoiceLibrary, type Cast } from "./voices";

const TABS = [
  { id: "voiceover", label: "Voiceover" }, { id: "story", label: "Story voices" }, { id: "voices", label: "Voice library" }, { id: "characters", label: "My characters" },
  { id: "sounds", label: "Sound effects" }, { id: "transcribe", label: "Transcribe" }, { id: "clean", label: "Clean up" }, { id: "edit", label: "Edit sound" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** What the server needs to say something in exactly this voice. */
const voiceBody = (v: VoiceChoice) => ({ model: v.model, voice: v.voice, voiceName: v.voiceName, directions: v.directions, emotion: v.emotion || undefined, speed: v.speed, pitch: v.pitch, effect: v.effect || undefined, pronunciations: v.pronunciations.filter((p) => p.from && p.to) });

/** Finds the closest stock voice for a library profile on the best model the plan has. */
function useDefaultVoice() {
  const { best } = useSpeechModels();
  const [live, setLive] = useState<{ id: string; name: string; detail: string }[]>([]);
  const needs = best?.options.voices === "eleven" ? best.id : null;
  useEffect(() => {
    if (needs) api<{ voices: typeof live }>(`/api/voices?model=${needs}`).then((r) => setLive(r.voices), () => {});
  }, [needs]);
  return { best, live };
}

export function AudioStudio({ query }: { query: Record<string, string | undefined> }) {
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === query.tab) ? (query.tab as Tab) : "voiceover");
  const [source, setSource] = useState<Creation | null>(null);
  useCreation(query.from, setSource);
  const { cast, load } = useCast();
  const library = useCreations({ kind: ["audio"] });
  const [open, setOpen] = useState<Creation | null>(null);
  const speech = useSpeechModels();
  const made = (l: Creation[] | null) => l && library.add(l);
  const needsSpeech = ["voiceover", "story", "voices", "characters"].includes(tab);
  return (
    <Page title="Audio Studio">
      <Tabs label="Audio tools" value={tab} onChange={setTab} items={TABS as never} />
      {needsSpeech && !speech.models.length ? (
        <NotSetUp what="Voices" />
      ) : (
        <>
          {tab === "voiceover" && <Voiceover cast={cast} onMade={made} />}
          {tab === "story" && <Stories open={query.open} cast={cast} />}
          {tab === "voices" && <Library cast={cast} reload={load} />}
          {tab === "characters" && <Characters cast={cast} reload={load} />}
          {tab === "sounds" && <Sounds onMade={made} />}
          {tab === "transcribe" && <Transcribe source={source} setSource={setSource} />}
          {tab === "clean" && <Clean source={source} setSource={setSource} onMade={made} />}
          {tab === "edit" && <EditSound source={source} setSource={setSource} onMade={made} />}
        </>
      )}
      {["voiceover", "sounds", "clean", "edit"].includes(tab) && (
        <div className="mt-8">
          {library.items?.length ? <Mosaic items={library.items} onOpen={setOpen} /> : library.items && <Empty title="Your recordings will appear here" />}
          {library.more && <Button variant="secondary" className="mx-auto mt-3 block" onClick={library.loadMore}>Show more</Button>}
        </div>
      )}
      <CreationDialog creation={open && (library.items?.find((c) => c.id === open.id) ?? null)} onClose={() => setOpen(null)} onChange={library.patch} onDelete={library.drop} />
    </Page>
  );
}

function Voiceover({ cast, onMade }: { cast: Cast | null; onMade: (c: Creation[] | null) => void }) {
  const { best, live } = useDefaultVoice();
  const [text, setText] = useState("");
  const [picked, setVoice] = useState<VoiceChoice | null>(null);
  const { generate, busy } = useGenerate();
  const all = useApp((s) => s.mediaModels);
  const fallback = useMemo(() => {
    if (!best) return null;
    const v = castVoices([{ key: "a", category: "female" }], 0).a;
    return defaultChoice(v, best, live);
  }, [best, live]);
  const voice = picked ?? fallback;
  const model = all.find((m) => m.id === voice?.model);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <Card className="flex flex-col">
        <textarea aria-label="What to say" className="field min-h-64 flex-1" maxLength={4000} placeholder="Type or paste what you want said" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-sm text-ink-3 tabular-nums">{text.length.toLocaleString()} / 4,000</span>
          <GenerateButton busy={busy} label="Make voiceover" disabled={!text.trim() || !voice} cost={model && text.trim() ? creditCost(model, { characters: text.trim().length }) : 0} onClick={async () => onMade(await generate({ ...voiceBody(voice!), task: "speech", prompt: text, note: { text: text.slice(0, 300) } }))} />
        </div>
      </Card>
      <Card>
        <div className="mb-4 flex items-center justify-between"><p className="font-medium">Voice</p><VoiceButton value={voice ?? undefined} onChange={setVoice} cast={cast} /></div>
        {voice && <VoiceControls value={voice} onChange={setVoice} />}
      </Card>
    </div>
  );
}

function defaultChoice(v: VoiceProfile, model: MediaModelOption, live: Voice[]): VoiceChoice | null {
  const voice = baseVoice(v, model, live) ?? live[0]?.id;
  return voice ? fromProfile(v, model, voice) : null;
}

function Library({ cast, reload }: { cast: Cast | null; reload: () => void }) {
  const [saving, setSaving] = useState<VoiceChoice | null>(null);
  const [designing, setDesigning] = useState(false);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-2">Play a sample, then pick a voice to turn it into a character of your own.</p>
        <DesignButton onOpen={() => setDesigning(true)} />
      </div>
      <VoiceLibrary extra={cast} onPick={setSaving} />
      <CharacterDialog key={saving?.voiceName ?? "none"} open={saving !== null} start={saving ? { choice: saving } : undefined} cast={cast} onClose={() => setSaving(null)} onSaved={reload} />
      {designing && <DesignDialog onClose={() => setDesigning(false)} onSaved={reload} />}
    </>
  );
}

function DesignButton({ onOpen }: { onOpen: () => void }) {
  const store = useAppStore();
  const has = useApp((s) => s.plan.features.includes("voice_design"));
  const able = useApp((s) => s.mediaModels.some((m) => m.ready && m.options.design));
  if (!able) return null;
  return <Button variant="secondary" onClick={() => (has ? onOpen() : store.getState().set({ upgrade: { what: FEATURES.voice_design.label, gain: FEATURES.voice_design.gain, rank: 2 } }))}><Plus size={16} /> Design a new voice</Button>;
}

/** Makes an original voice from words. There's no way to upload someone's recording. */
function DesignDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const store = useAppStore();
  const [description, setDescription] = useState("");
  const [name, setName] = useState("");
  const [previews, setPreviews] = useState<{ id: string; audio: string }[]>([]);
  const [busy, setBusy] = useState("");
  const player = usePlayer();
  const post = async <T,>(what: string, body: unknown) => {
    setBusy(what);
    try {
      return await api<T>("/api/voices/design", { method: "POST", body });
    } catch (e) {
      store.getState().fail(e);
    } finally {
      setBusy("");
    }
  };
  return (
    <Dialog open onClose={onClose} title="Design a new voice" className="max-w-lg">
      <div className="space-y-4">
        <Field label="Describe the voice" hint="Age, pitch, accent, texture and mood. Describe a character you made up, not a real person.">{(p) => <textarea {...p} className="field min-h-28" maxLength={1000} placeholder="An older lighthouse keeper, gravelly and slow, with a dry sense of humour and a soft coastal accent" value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
        <Button variant={previews.length ? "secondary" : "primary"} busy={busy === "try"} disabled={description.trim().length < 20} onClick={async () => {
          const r = await post<{ previews: { id: string; audio: string }[] }>("try", { action: "try", description });
          if (r) setPreviews(r.previews);
          void store.getState().refreshPlan();
        }}>{busy === "try" ? "Making three voices…" : previews.length ? "Try again" : "Make three to choose from"}</Button>
        {previews.length > 0 && (
          <>
            <Field label="Name">{(p) => <input {...p} className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <ul className="space-y-2">
              {previews.map((v, i) => (
                <li key={v.id} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                  <PlayButton player={player} src={v.audio.startsWith("data:") ? v.audio : `data:audio/mpeg;base64,${v.audio}`} label={`voice ${i + 1}`} />
                  <span className="flex-1">Voice {i + 1}</span>
                  <Button size="sm" disabled={!name.trim()} busy={busy === v.id} onClick={async () => {
                    if (await post(v.id, { action: "keep", id: v.id, name, description })) {
                      store.getState().toast(`${name} is in your voice library, under Mine.`);
                      onSaved();
                      onClose();
                    }
                  }}>Keep</Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
}

function Characters({ cast, reload }: { cast: Cast | null; reload: () => void }) {
  const store = useAppStore();
  const [editing, setEditing] = useState<{ character?: Character; choice?: VoiceChoice } | null>(null);
  const [deleting, setDeleting] = useState<Character | null>(null);
  if (!cast) return null;
  const groups = [...cast.series.map((s) => ({ id: s.id as string | null, name: s.name, notes: s.notes })), { id: null, name: "Not in a series", notes: "" }].map((g) => ({ ...g, people: cast.characters.filter((c) => c.series_id === g.id) }));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-ink-2">A character keeps one exact voice, with all its settings. Use them in stories and films, and they’ll sound the same every time.</p>
        <Button onClick={() => setEditing({})}><Plus size={16} /> New character</Button>
      </div>
      {!cast.characters.length ? (
        <Empty title="No characters yet">Give a voice a name and a personality, and it’s ready for your next episode.</Empty>
      ) : (
        groups.filter((g) => g.people.length).map((g) => (
          <section key={g.id ?? "none"} className="mb-6">
            <h2 className="font-display mb-2 font-semibold">{g.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.people.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-raised p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.look_id && <img src={mediaUrl(c.look_id)} alt="" className="size-12 rounded-lg object-cover" />}
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing({ character: c })}>
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block truncate text-sm text-ink-2">{c.narrator ? "Narrator, " : ""}{c.voice_name || "Custom voice"}</span>
                  </button>
                  <IconButton label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={15} /></IconButton>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <CharacterDialog key={editing?.character?.id ?? "new"} open={editing !== null} start={editing ?? undefined} cast={cast} onClose={() => setEditing(null)} onSaved={reload} />
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name}?`} action="Delete" body={<p>Recordings you’ve already made stay as they are.</p>} onConfirm={async () => {
        try {
          await api(`/api/characters?id=${deleting!.id}`, { method: "DELETE" });
          reload();
        } catch (e) {
          store.getState().fail(e);
        }
      }} />
    </>
  );
}

const TRY_LINE = "I told you there was something behind that door. You just didn’t want to listen.";
function CharacterDialog({ open, start, cast, onClose, onSaved }: { open: boolean; start?: { character?: Character; choice?: VoiceChoice }; cast: Cast | null; onClose: () => void; onSaved: () => void }) {
  const store = useAppStore();
  const c = start?.character;
  const [name, setName] = useState(c?.name ?? "");
  const [voice, setVoice] = useState<VoiceChoice | undefined>(c ? choiceOf(c) : start?.choice);
  const [series, setSeries] = useState(c?.series_id ?? "");
  const [newSeries, setNewSeries] = useState("");
  const [narrator, setNarrator] = useState(c?.narrator ?? false);
  const [appearance, setAppearance] = useState(c?.appearance ?? "");
  const [line, setLine] = useState(TRY_LINE);
  const [sample, setSample] = useState<Creation | null>(null);
  const [busy, setBusy] = useState(false);
  const { generate, busy: trying } = useGenerate();
  usePoll(sample, setSample);
  const allowed = useApp((s) => s.plan.features.includes("characters"));
  const save = async () => {
    if (!allowed) return store.getState().set({ upgrade: { what: FEATURES.characters.label, gain: FEATURES.characters.gain, rank: 2 } });
    setBusy(true);
    try {
      const seriesId = series === "new" ? (await api<{ series: { id: string } }>("/api/series", { method: "POST", body: { name: newSeries } })).series.id : series || null;
      await api("/api/characters", { method: "POST", body: { id: c?.id, series_id: seriesId, name, narrator, model_id: voice!.model, voice: voice!.voice, voice_name: voice!.voiceName, directions: voice!.directions, emotion: voice!.emotion, speed: voice!.speed, pitch: voice!.pitch, effect: voice!.effect, appearance, look_id: c?.look_id ?? null, pronunciations: voice!.pronunciations.filter((p) => p.from.trim() && p.to.trim()) } });
      store.getState().toast(`${name} is saved.`);
      onSaved();
      onClose();
    } catch (e) {
      store.getState().fail(e);
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onClose={onClose} title={c ? c.name : "New character"} className="max-w-3xl">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <Field label="Name">{(p) => <input {...p} className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Series">{(p) => <select {...p} className="field" value={series} onChange={(e) => setSeries(e.target.value)}><option value="">None</option>{cast?.series.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="new">New series…</option></select>}</Field>
          {series === "new" && <Field label="Series name">{(p) => <input {...p} className="field" maxLength={80} placeholder="In This Town" value={newSeries} onChange={(e) => setNewSeries(e.target.value)} />}</Field>}
          <Field label="What they look like" hint="Used when they appear in a film.">{(p) => <textarea {...p} className="field min-h-20" maxLength={1000} value={appearance} onChange={(e) => setAppearance(e.target.value)} />}</Field>
          <Switch label="Narrator" description="Tells the story and is never seen." checked={narrator} onChange={setNarrator} />
          <div className="rounded-xl border border-line p-3">
            <textarea aria-label="A line to try" className="field min-h-16" maxLength={300} value={line} onChange={(e) => setLine(e.target.value)} />
            <div className="mt-2 flex items-center gap-3">
              <Button variant="secondary" size="sm" disabled={!voice || !line.trim()} busy={trying || Boolean(sample && isBusy(sample))} onClick={async () => { const r = await generate({ ...voiceBody(voice!), task: "speech", prompt: line, note: { title: `${name || "Character"} test` } }); if (r) setSample(r[0]); }}>Hear this line</Button>
              {sample?.status === "ready" && <audio src={mediaUrl(sample.id)} controls autoPlay className="h-9 min-w-0 flex-1" />}
              {sample?.status === "failed" && <span className="text-sm text-ember">{sample.error}</span>}
            </div>
          </div>
        </div>
        <div>
          <div className="mb-4 flex items-center justify-between"><p className="font-medium">Voice</p><VoiceButton value={voice} onChange={setVoice} cast={cast} /></div>
          {voice && <VoiceControls value={voice} onChange={setVoice} />}
        </div>
      </div>
      <Button className="mt-5 w-full" busy={busy} disabled={!name.trim() || !voice || (series === "new" && !newSeries.trim())} onClick={save}>Save character</Button>
    </Dialog>
  );
}

/** Follows one creation until it's finished. */
function usePoll(c: Creation | null, set: (c: Creation) => void) {
  const store = useAppStore();
  const id = c && isBusy(c) ? c.id : null;
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => {
      api<{ creations: Creation[] }>(`/api/creations?ids=${id}`).then(({ creations: [now] }) => {
        if (!now) return;
        set(now);
        if (!isBusy(now)) void store.getState().refreshPlan();
      }, () => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [id, set, store]);
}

/* ── Story voices ── */

interface StoryLine { id: string; speaker: string; text: string; emotion: string; pause: number; sound: string; take?: string; duration?: number; soundTake?: string }
interface Person { key: string; name: string; narrator: boolean; about: string; voice: VoiceChoice | null; savedId?: string }
interface StoryContent { script: string; people: Person[]; lines: StoryLine[]; seriesId: string | null; music?: { id: string; duration: number; title: string } | null }

function Stories({ open, cast }: { open?: string; cast: Cast | null }) {
  const store = useAppStore();
  const { items, add, drop } = useCreations({ kind: ["story"] });
  const [current, setCurrent] = useState<Creation | null>(null);
  useCreation(open, setCurrent);
  if (current && cast) return <StoryEditor key={current.id} story={current} cast={cast} onClose={() => setCurrent(null)} onDelete={() => (drop(current.id), setCurrent(null))} />;
  const create = async () => {
    try {
      const { creation } = await api<{ creation: Creation }>("/api/creations", { method: "POST", body: { kind: "story", title: "Untitled story", content: { script: "", people: [], lines: [], seriesId: null } } });
      add([creation]);
      setCurrent(creation);
    } catch (e) {
      store.getState().fail(e);
    }
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-ink-2">Paste a script and NOVA works out who’s speaking, gives everyone their own voice, and records the lot. Change one line without redoing the rest.</p>
        <Button onClick={create}><Plus size={16} /> New story</Button>
      </div>
      {items?.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
          {items.map((c) => (
            <li key={c.id}><button type="button" className="flex w-full justify-between gap-4 px-4 py-3 text-left hover:bg-ink/4" onClick={() => api<{ creation: Creation }>(`/api/creations/${c.id}`).then((r) => setCurrent(r.creation), (e) => store.getState().fail(e))}><span className="truncate font-medium">{c.title}</span><span className="shrink-0 text-sm text-ink-3">{new Date(c.updated_at).toLocaleDateString()}</span></button></li>
          ))}
        </ul>
      ) : items && <Empty title="No stories yet" />}
    </>
  );
}

const readPlan = (text: string) => {
  const from = text.indexOf("{");
  const plan = JSON.parse(text.slice(from, text.lastIndexOf("}") + 1)) as { characters: { name: string; narrator?: boolean; about?: string; category?: string }[]; lines: { speaker: string; text: string; emotion?: string; pause?: number; sound?: string }[] };
  if (!Array.isArray(plan.lines) || !plan.lines.length) throw new Error("empty");
  return plan;
};

function StoryEditor({ story, cast, onClose, onDelete }: { story: Creation; cast: Cast; onClose: () => void; onDelete: () => void }) {
  const store = useAppStore();
  const [title, setTitle] = useState(story.title);
  const [s, setS] = useState(story.content as StoryContent);
  const { write, busy: writing } = useWriter();
  const { best, live } = useDefaultVoice();
  const plan = useApp((x) => x.plan);
  const models = useApp((x) => x.mediaModels);
  const { generate } = useGenerate();
  const [takes, setTakes] = useState<Record<string, Creation>>({});
  const [deleting, setDeleting] = useState(false);
  const [mixing, setMixing] = useState(false);
  const [mix, setMix] = useState<Creation | null>(null);
  usePoll(mix, setMix);
  const player = usePlayer();
  const update = (c: Partial<StoryContent>) => setS((x) => ({ ...x, ...c }));
  const setLine = useCallback((id: string, c: Partial<StoryLine>) => setS((x) => ({ ...x, lines: x.lines.map((l) => (l.id === id ? { ...l, ...c } : l)) })), []);
  const saving = useAutosave(useMemo(() => ({ title, s }), [title, s]), (v) => api(`/api/creations/${story.id}`, { method: "PATCH", body: { title: v.title.trim() || "Untitled story", content: v.s } }).catch((e) => { store.getState().fail(e); throw e; }));
  const soundTask = useTask("sound_effect");
  const allowed = plan.features.includes("story_voices");
  const upgrade = () => store.getState().set({ upgrade: { what: FEATURES.story_voices.label, gain: FEATURES.story_voices.gain, rank: 2 } });

  // Follow every recording that's still being made.
  const waiting = Object.values(takes).filter(isBusy).map((c) => c.id).slice(0, 40).join(",");
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      api<{ creations: Creation[] }>(`/api/creations?ids=${waiting}`).then(({ creations }) => {
        setTakes((t) => {
          const next = { ...t };
          for (const [key, c] of Object.entries(t)) next[key] = creations.find((x) => x.id === c.id) ?? c;
          return next;
        });
        if (creations.some((c) => !isBusy(c))) void store.getState().refreshPlan();
      }, () => {});
    }, 1800);
    return () => clearInterval(timer);
  }, [waiting, store]);
  const used = useRef(new Set<string>());
  useEffect(() => {
    for (const [key, c] of Object.entries(takes)) {
      if (c.status !== "ready" || used.current.has(c.id)) continue;
      used.current.add(c.id);
      const [kind, id] = key.split(":");
      // Results arrive from the server, so this follows an outside change.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (kind === "line") setLine(id, { take: c.id, duration: c.duration ?? 1 });
      else setLine(id, { soundTake: c.id });
    }
  }, [takes, setLine]);

  const castIt = async () => {
    if (!allowed) return upgrade();
    const result = await write({ tool: "script", mode: "cast", messages: [{ role: "user", text: s.script }] });
    if (!result) return;
    try {
      const made = readPlan(result.text);
      const people = made.characters.map((c, i) => ({ key: `p${i}`, name: c.name, narrator: Boolean(c.narrator), about: c.about ?? "", category: c.category ?? "male" }));
      const fresh = castVoices(people.map((p) => ({ key: p.key, category: p.narrator ? "narrator" : p.category, about: p.about })), plan.rank);
      const saved = cast.characters.filter((c) => c.series_id === s.seriesId && s.seriesId);
      update({
        people: people.map((p) => {
          const known = saved.find((c) => c.name.toLowerCase() === p.name.toLowerCase() || (c.narrator && p.narrator));
          return { key: p.key, name: p.name, narrator: p.narrator, about: p.about, voice: known ? choiceOf(known) : best ? defaultChoice(fresh[p.key], best, live) : null, savedId: known?.id };
        }),
        lines: made.lines.map((l, i) => ({ id: `l${i + 1}`, speaker: people.find((p) => p.name.toLowerCase() === String(l.speaker).toLowerCase())?.key ?? people.find((p) => p.narrator)?.key ?? "p0", text: String(l.text).slice(0, 4000), emotion: (EMOTIONS as readonly string[]).includes(l.emotion ?? "") ? l.emotion! : "", pause: Math.min(3, Math.max(0, Number(l.pause) || 0.35)), sound: String(l.sound ?? "").slice(0, 300) })),
      });
    } catch {
      store.getState().toast("The script couldn’t be split up this time. Try again.", "error");
    }
  };
  const record = async (l: StoryLine) => {
    const person = s.people.find((p) => p.key === l.speaker);
    if (!person?.voice) return store.getState().toast(`${person?.name ?? "This speaker"} needs a voice first.`, "error");
    const r = await generate({ ...voiceBody(person.voice), task: "speech", prompt: l.text, emotion: plan.features.includes("emotions") ? l.emotion || person.voice.emotion || undefined : undefined, note: { title: `${person.name}: ${l.text}`.slice(0, 200), text: l.text.slice(0, 300) } });
    if (r) setTakes((t) => ({ ...t, [`line:${l.id}`]: r[0] }));
    return Boolean(r);
  };
  const missing = s.lines.filter((l) => !l.take && l.text.trim() && !(takes[`line:${l.id}`] && isBusy(takes[`line:${l.id}`])));
  const cost = (l: StoryLine) => {
    const m = models.find((x) => x.id === s.people.find((p) => p.key === l.speaker)?.voice?.model);
    return m ? creditCost(m, { characters: l.text.length }) : 0;
  };
  const placed = () => {
    let at = 0;
    return s.lines.flatMap((l) => {
      if (!l.take) return [];
      const start = at;
      at += (l.duration ?? 1) + l.pause;
      return [{ ...l, at: start }];
    });
  };
  const track = () => {
    const lines = placed();
    return [
      ...lines.map((l) => ({ id: l.take!, title: l.text.slice(0, 80), track: "voice" as const, at: l.at, from: 0, to: l.duration ?? 1, volume: 1, fade: 0, loop: false, tempo: 1 })),
      ...lines.filter((l) => l.soundTake).map((l) => ({ id: l.soundTake!, title: l.sound.slice(0, 80), track: "sound" as const, at: l.at, from: 0, to: 6, volume: 0.6, fade: 0.2, loop: false, tempo: 1 })),
      ...(s.music ? [{ id: s.music.id, title: s.music.title, track: "music" as const, at: 0, from: 0, to: s.music.duration, volume: 0.5, fade: 1.5, loop: true, tempo: 1 }] : []),
    ];
  };
  const ready = s.lines.length > 0 && s.lines.every((l) => l.take);
  const [recording, setRecording] = useState(false);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onClose}>All stories</Button>
        <input aria-label="Story name" className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-lg font-medium hover:bg-ink/5" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <span role="status" className="text-sm text-ink-3">{saving === "saved" ? "Saved" : saving === "saving" ? "Saving…" : "Not saved"}</span>
        <IconButton label="Delete story" onClick={() => setDeleting(true)}><Trash2 size={16} /></IconButton>
      </div>
      <Card>
        <textarea aria-label="Script" className="field min-h-44" maxLength={60_000} placeholder="Paste a script or story, or describe one and ask NOVA to write it" value={s.script} onChange={(e) => update({ script: e.target.value })} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select aria-label="Series" className="field w-auto" value={s.seriesId ?? ""} onChange={(e) => update({ seriesId: e.target.value || null })}><option value="">Not part of a series</option>{cast.series.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <span className="flex-1" />
          <Button variant="secondary" busy={writing} disabled={s.script.trim().length < 5} onClick={async () => {
            const series = cast.series.find((x) => x.id === s.seriesId);
            const people = cast.characters.filter((c) => c.series_id === s.seriesId && s.seriesId).map((c) => `${c.name}${c.narrator ? " (narrator)" : ""}: ${c.directions}`);
            const r = await write({ tool: "script", mode: "write", messages: [{ role: "user", text: `${series ? `Series: ${series.name}. ${series.notes}\nCast:\n${people.join("\n")}\n\n` : ""}Write this as a script: ${s.script}` }] });
            if (r?.text) update({ script: r.text });
          }}>Write it as a script</Button>
          <Button busy={writing} disabled={s.script.trim().length < 5} onClick={castIt}>{writing ? "Working…" : s.lines.length ? "Cast again" : "Cast the voices"}</Button>
        </div>
      </Card>
      {s.people.length > 0 && (
        <Card>
          <h2 className="font-display mb-3 font-semibold">Cast</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {s.people.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2">
                <div className="min-w-0"><p className="truncate font-medium">{p.name}</p><p className="truncate text-sm text-ink-2">{p.savedId ? "Same voice as last time" : p.about}</p></div>
                <VoiceButton label={`${p.name}’s voice`} cast={cast} value={p.voice ?? undefined} onChange={(voice) => update({ people: s.people.map((x) => (x.key === p.key ? { ...x, voice, savedId: undefined } : x)), lines: s.lines.map((l) => (l.speaker === p.key ? { ...l, take: undefined } : l)) })} />
              </li>
            ))}
          </ul>
          {!s.people.every((p) => p.savedId) && s.people.every((p) => p.voice) && (
            <Button variant="ghost" size="sm" className="mt-3" onClick={async () => {
              if (!plan.features.includes("characters")) return store.getState().set({ upgrade: { what: FEATURES.characters.label, gain: FEATURES.characters.gain, rank: 2 } });
              try {
                const seriesId = s.seriesId ?? (await api<{ series: { id: string } }>("/api/series", { method: "POST", body: { name: title.trim() || "My series" } })).series.id;
                const people = await Promise.all(s.people.map(async (p) => p.savedId ? p : { ...p, savedId: (await api<{ character: Character }>("/api/characters", { method: "POST", body: { series_id: seriesId, name: p.name, narrator: p.narrator, model_id: p.voice!.model, voice: p.voice!.voice, voice_name: p.voice!.voiceName, directions: p.voice!.directions, emotion: p.voice!.emotion, speed: p.voice!.speed, pitch: p.voice!.pitch, effect: p.voice!.effect, pronunciations: p.voice!.pronunciations } })).character.id }));
                update({ people, seriesId });
                store.getState().toast("Cast saved. Pick this series in your next story and they’ll come back.");
              } catch (e) {
                store.getState().fail(e);
              }
            }}>Keep this cast for the series</Button>
          )}
        </Card>
      )}
      {s.lines.length > 0 && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-semibold">Lines</h2>
            {missing.length > 0 && <Button busy={recording} onClick={async () => {
              setRecording(true);
              for (const l of missing) if (!(await record(l))) break;
              setRecording(false);
            }}>{recording ? "Sending…" : missing.length === s.lines.length ? "Record everything" : `Record ${missing.length} more`} {!recording && <Credits n={missing.reduce((n, l) => n + cost(l), 0)} />}</Button>}
          </div>
          <ol className="space-y-2">
            {s.lines.map((l, i) => {
              const take = takes[`line:${l.id}`];
              const sound = takes[`sound:${l.id}`];
              const edit = (c: Partial<StoryLine>) => setLine(l.id, { ...c, take: undefined });
              return (
                <li key={l.id} className="rounded-xl border border-line p-2.5">
                  <div className="flex flex-wrap items-start gap-2 md:flex-nowrap">
                    <div className="w-9 shrink-0 pt-0.5">{take && isBusy(take) ? <span className="nova block size-9 animate-pulse rounded-full" role="status" aria-label="Recording" /> : l.take ? <PlayButton player={player} src={mediaUrl(l.take)} label={`line ${i + 1}`} /> : null}</div>
                    <select aria-label={`Who says line ${i + 1}`} className="field w-34 shrink-0" value={l.speaker} onChange={(e) => edit({ speaker: e.target.value })}>{s.people.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
                    <textarea aria-label={`Line ${i + 1}`} rows={1} className="field min-w-48 flex-1 [field-sizing:content]" maxLength={4000} value={l.text} onChange={(e) => edit({ text: e.target.value })} />
                    <select aria-label={`Emotion for line ${i + 1}`} className="field w-30 shrink-0 capitalize" value={l.emotion} onChange={(e) => plan.features.includes("emotions") ? edit({ emotion: e.target.value }) : store.getState().set({ upgrade: { what: FEATURES.emotions.label, gain: FEATURES.emotions.gain, rank: 2 } })}><option value="">Natural</option>{EMOTIONS.map((e) => <option key={e} value={e}>{e}</option>)}</select>
                    <div className="flex shrink-0">
                      <IconButton label={l.take ? "Record this line again" : "Record this line"} disabled={Boolean(take && isBusy(take))} onClick={() => void record(l)}><RefreshCw size={15} /></IconButton>
                      <IconButton label="Move up" disabled={!i} onClick={() => update({ lines: swap(s.lines, i, i - 1) })}><ArrowUp size={15} /></IconButton>
                      <IconButton label="Move down" disabled={i === s.lines.length - 1} onClick={() => update({ lines: swap(s.lines, i, i + 1) })}><ArrowDown size={15} /></IconButton>
                      <IconButton label="Delete line" onClick={() => update({ lines: s.lines.filter((x) => x.id !== l.id) })}><Trash2 size={15} /></IconButton>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 pl-11 text-sm text-ink-2">
                    <label className="flex items-center gap-2">Pause after <input type="number" step={0.1} min={0} max={3} className="field w-18" value={l.pause} onChange={(e) => setLine(l.id, { pause: Math.min(3, Math.max(0, +e.target.value || 0)) })} /></label>
                    <label className="flex min-w-52 flex-1 items-center gap-2">Sound <input className="field" maxLength={300} placeholder="A door creaks open" value={l.sound} onChange={(e) => setLine(l.id, { sound: e.target.value, soundTake: undefined })} /></label>
                    {l.sound.trim() && soundTask.connected && (l.soundTake ? <PlayButton player={player} src={mediaUrl(l.soundTake)} label="sound" /> : <GenerateButton task={soundTask} label="Make sound" busy={Boolean(sound && isBusy(sound))} cost={costFor(soundTask.model, { duration: soundTask.model?.options.durations?.[0] })} onClick={async () => { const r = await generate({ model: soundTask.model!.id, task: "sound_effect", prompt: l.sound, duration: soundTask.model!.options.durations?.[0] }); if (r) setTakes((t) => ({ ...t, [`sound:${l.id}`]: r[0] })); }} />)}
                    {take?.status === "failed" && !l.take && <span className="text-ember">{take.error}</span>}
                  </div>
                </li>
              );
            })}
          </ol>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => update({ lines: [...s.lines, { id: `l${Math.max(...s.lines.map((l) => +l.id.slice(1) || 0)) + 1}`, speaker: s.lines.at(-1)!.speaker, text: "", emotion: "", pause: 0.35, sound: "" }] })}><Plus size={14} /> Add a line</Button>
        </Card>
      )}
      {s.lines.length > 0 && (
        <Card className="grid gap-5 md:grid-cols-2">
          <FileSlot label="Background music (optional)" kinds={["music", "audio"]} value={s.music ? ({ id: s.music.id, title: s.music.title, duration: s.music.duration, mime: "audio/mpeg" } as Creation) : null} onChange={(c) => update({ music: c ? { id: c.id, title: c.title, duration: c.duration ?? 30 } : null })} />
          <div className="flex flex-col justify-end gap-3">
            {mix?.status === "ready" && <audio src={mediaUrl(mix.id)} controls className="w-full" />}
            {mix?.status === "failed" && <p className="text-sm text-ember">{mix.error}</p>}
            {!ready && <p className="text-sm text-ink-2">Record every line to put the story together.</p>}
            <Button disabled={!ready} busy={mixing || Boolean(mix && isBusy(mix))} onClick={async () => { setMixing(true); const r = await generate({ do: "mix", title: title || "Story", audio: track() }, "/api/render"); if (r) setMix(r[0]); setMixing(false); }}>{mix && isBusy(mix) ? "Mixing…" : "Mix into one recording"}</Button>
            <Button variant="secondary" disabled={!ready} onClick={async () => {
              try {
                const { creation } = await api<{ creation: Creation }>("/api/creations", { method: "POST", body: { kind: "edit", title: title || "Story", content: { timeline: { aspect: "16:9", height: 720, fps: 30, clips: [], audio: track(), texts: [], roomTone: false } } } });
                goTo(`/video/edit/${creation.id}`);
              } catch (e) {
                store.getState().fail(e);
              }
            }}>Open in the video editor</Button>
          </div>
        </Card>
      )}
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} title="Delete this story?" action="Delete" body={<p>The script and its cast list go. Recordings stay in My Creations.</p>} onConfirm={async () => { try { await api(`/api/creations/${story.id}`, { method: "DELETE" }); onDelete(); } catch (e) { store.getState().fail(e); } }} />
    </div>
  );
}
const swap = <T,>(list: T[], a: number, b: number) => list.map((x, i) => (i === a ? list[b] : i === b ? list[a] : x));

/* ── Single tools ── */

const IDEAS = ["Footsteps on gravel", "Door creaking open", "Rain on a tin roof", "Crowd cheering in a hall", "Small explosion, distant", "Magic spell shimmer", "Car starting on a cold morning", "Suspense riser, low and slow", "Children playing in a park", "Wind through an old house"];
function Sounds({ onMade }: { onMade: (c: Creation[] | null) => void }) {
  const [prompt, setPrompt] = useState("");
  const task = useTask("sound_effect");
  const settings = useMediaSettings(task);
  const { generate, busy } = useGenerate();
  if (!task.connected) return <NotSetUp what="Sound effects" />;
  return (
    <Card>
      <textarea aria-label="Describe the sound" className="field min-h-24" maxLength={1000} placeholder="Heavy rain on a tin roof, thunder rolling far away" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <div className="mt-2 flex flex-wrap gap-1.5">{IDEAS.map((i) => <button key={i} type="button" onClick={() => setPrompt(i)} className="h-8 rounded-full border border-line px-3 text-sm text-ink-2 hover:text-ink">{i}</button>)}</div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5"><ModelPicker task={task} />{settings.controls}<GenerateButton className="ml-auto" task={task} busy={busy} label="Make sound" disabled={!prompt.trim()} cost={costFor(task.model, settings)} onClick={async () => onMade(await generate({ model: task.model!.id, task: "sound_effect", prompt, duration: settings.duration }))} /></div>
    </Card>
  );
}

function Transcribe({ source, setSource }: { source: Creation | null; setSource: (c: Creation | null) => void }) {
  const task = useTask("transcribe");
  const { generate, busy } = useGenerate();
  const store = useAppStore();
  const [job, setJob] = useState<Creation | null>(null);
  const [result, setResult] = useState<{ text: string; words: Word[] } | null>(null);
  usePoll(job, setJob);
  const done = job?.status === "ready" ? job.id : null;
  useEffect(() => {
    if (done) api<{ creation: Creation }>(`/api/creations/${done}`).then((r) => setResult(r.creation.content as { text: string; words: Word[] }), (e) => store.getState().fail(e));
  }, [done, store]);
  if (!task.connected) return <NotSetUp what="Transcription" />;
  const save = (name: string, text: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const file = (source?.title || "transcript").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60);
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <Card className="space-y-4">
        <FileSlot label="Recording or video" kinds={["audio", "video", "music"]} value={source} onChange={(c) => { setSource(c); setJob(null); setResult(null); }} />
        <ModelPicker task={task} />
        <GenerateButton className="w-full" task={task} label="Transcribe" busy={busy || Boolean(job && isBusy(job))} disabled={!source} cost={costFor(task.model, { seconds: source?.duration ?? undefined })} onClick={async () => { setResult(null); const r = await generate({ model: task.model!.id, task: "transcribe", inputs: [{ role: "audio", id: source!.id }], note: { title: `Transcript of ${source!.title}`.slice(0, 200) } }); if (r) setJob(r[0]); }} />
      </Card>
      <Card>
        {result ? (
          <>
            <div className="mb-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={async () => (await copyText(result.text)) && store.getState().toast("Copied.")}>Copy</Button>
              <Button size="sm" variant="secondary" onClick={() => save(`${file}.txt`, result.text)}>Text file</Button>
              {result.words.length > 0 && <Button size="sm" variant="secondary" onClick={() => save(`${file}.srt`, srt(result.words))}>Subtitles (SRT)</Button>}
            </div>
            <p className="whitespace-pre-wrap">{result.text}</p>
          </>
        ) : (
          <p className={job?.status === "failed" ? "text-ember" : "text-ink-3"}>{job ? (job.status === "failed" ? job.error : "Listening…") : "The words will appear here."}</p>
        )}
      </Card>
    </div>
  );
}
export function srt(words: Word[]) {
  const lines: Word[][] = [];
  for (const w of words) {
    const l = lines.at(-1);
    if (!l || l.map((x) => x.text).join(" ").length + w.text.length > 42 || w.start - l.at(-1)!.end > 0.8) lines.push([w]);
    else l.push(w);
  }
  const t = (s: number) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
  return lines.map((l, i) => `${i + 1}\n${t(l[0].start)} --> ${t(l.at(-1)!.end)}\n${l.map((w) => w.text.trim()).join(" ")}\n`).join("\n");
}

function Clean({ source, setSource, onMade }: { source: Creation | null; setSource: (c: Creation | null) => void; onMade: (c: Creation[] | null) => void }) {
  const task = useTask("isolate");
  const { generate, busy } = useGenerate();
  const [quick, setQuick] = useState(false);
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card><FileSlot label="Recording or video" kinds={["audio", "video"]} value={source} onChange={setSource} /></Card>
      <Card className="space-y-5">
        <div>
          <p className="font-medium">Isolate the voice</p>
          <p className="mb-3 text-sm text-ink-2">Pulls the voice out from behind music, crowds and traffic.</p>
          {task.connected ? <div className="flex flex-wrap gap-1.5"><ModelPicker task={task} /><GenerateButton task={task} label="Isolate voice" busy={busy && !quick} disabled={!source} cost={costFor(task.model, { seconds: source?.duration ?? undefined })} onClick={async () => { setQuick(false); onMade(await generate({ model: task.model!.id, task: "isolate", inputs: [{ role: "audio", id: source!.id }], note: { title: `${source!.title} (voice only)`.slice(0, 200) } })); }} /></div> : <NotSetUp what="Voice isolation" />}
        </div>
        <div className="border-t border-line pt-4">
          <p className="font-medium">Quick clean</p>
          <p className="mb-3 text-sm text-ink-2">Lowers steady hiss and hum, trims silence at the ends and evens out the volume. Costs no credits.</p>
          <Button variant="secondary" busy={busy && quick} disabled={!source?.mime?.startsWith("audio/")} onClick={async () => { setQuick(true); onMade(await generate({ do: "sound", id: source!.id, title: `${source!.title} (clean)`.slice(0, 200), edit: { denoise: true, trimSilence: true, level: true } }, "/api/render")); }}>Quick clean</Button>
        </div>
      </Card>
    </div>
  );
}

function EditSound({ source, setSource, onMade }: { source: Creation | null; setSource: (c: Creation | null) => void; onMade: (c: Creation[] | null) => void }) {
  const start = { from: 0, to: 0, volume: 1, fadeIn: 0, fadeOut: 0, speed: 1, pitch: 0, denoise: false, level: false };
  const [e, setE] = useState(start);
  const { generate, busy } = useGenerate();
  const file = source?.mime?.startsWith("audio/") ? source : null;
  const end = e.to || (file?.duration ?? 0);
  const set = (c: Partial<typeof start>) => setE((x) => ({ ...x, ...c }));
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card><FileSlot label="Sound" kinds={["audio", "music"]} value={file} onChange={(c) => { setSource(c); setE(start); }} /><p className="mt-3 text-sm text-ink-3">Edits make a new file and leave the original alone. They cost no credits.</p></Card>
      <Card className="space-y-4">
        <Range label="Start" min={0} max={file?.duration ?? 1} step={0.05} value={e.from} onChange={(from) => set({ from: Math.min(from, end - 0.1) })} show={`${clock(e.from)} (${e.from.toFixed(1)} s)`} />
        <Range label="End" min={0} max={file?.duration ?? 1} step={0.05} value={end} onChange={(to) => set({ to: Math.max(to, e.from + 0.1) })} show={`${clock(end)} (${end.toFixed(1)} s)`} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Range label="Volume" min={0} max={3} step={0.05} value={e.volume} onChange={(volume) => set({ volume })} show={`${Math.round(e.volume * 100)}%`} />
          <Range label="Speed" min={0.5} max={2} step={0.05} value={e.speed} onChange={(speed) => set({ speed })} show={`${e.speed.toFixed(2)}×`} />
          <Range label="Pitch" min={-12} max={12} step={0.5} value={e.pitch} onChange={(pitch) => set({ pitch })} show={String(e.pitch)} />
          <Range label="Fade in" min={0} max={10} step={0.25} value={e.fadeIn} onChange={(fadeIn) => set({ fadeIn })} show={`${e.fadeIn} s`} />
          <Range label="Fade out" min={0} max={10} step={0.25} value={e.fadeOut} onChange={(fadeOut) => set({ fadeOut })} show={`${e.fadeOut} s`} />
        </div>
        <Switch label="Reduce background noise" checked={e.denoise} onChange={(denoise) => set({ denoise })} />
        <Switch label="Even out the volume" checked={e.level} onChange={(level) => set({ level })} />
        <Button className="w-full" busy={busy} disabled={!file} onClick={async () => onMade(await generate({ do: "sound", id: file!.id, title: `${file!.title} (edited)`.slice(0, 200), edit: { ...e, to: e.to || undefined } }, "/api/render"))}>Save as a new sound</Button>
      </Card>
    </div>
  );
}
