"use client";

import clsx from "clsx";
import { Check, Lock, Pause, Play, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Dialog, Field, IconButton } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { eligible, FEATURES, RANK_NAMES } from "@/lib/plans";
import type { Character, MediaModelOption, Series, Voice } from "@/lib/types";
import { baseVoice, EFFECT_NAMES, EMOTIONS, fromProfile, VOICE_CATEGORIES, VOICES, type VoiceCategory, type VoiceChoice, type VoiceProfile } from "@/lib/voices";
import { useApp, useAppStore } from "@/store/app";
import { Choices } from "./controls";

export interface DesignedVoice { id: string; model_id: string; voice: string; name: string; description: string }
export interface Cast { series: Series[]; characters: Character[]; designed: DesignedVoice[] }

export function useCast() {
  const [cast, setCast] = useState<Cast | null>(null);
  const load = useCallback(() => api<Cast>("/api/characters").then(setCast, () => setCast({ series: [], characters: [], designed: [] })), []);
  useEffect(() => void load(), [load]);
  return { cast, load };
}

export const choiceOf = (c: Character): VoiceChoice => ({ model: c.model_id, voice: c.voice, voiceName: c.voice_name, directions: c.directions, emotion: c.emotion, speed: c.speed, pitch: c.pitch, effect: c.effect, pronunciations: c.pronunciations });

let playing: HTMLAudioElement | null = null;
/** Plays one sound at a time across the whole page. */
export function usePlayer() {
  const store = useAppStore();
  const [current, setCurrent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => () => playing?.pause(), []);
  const toggle = async (src: string) => {
    playing?.pause();
    if (current === src) return setCurrent(null);
    setCurrent(src);
    setLoading(true);
    try {
      let url = src;
      if (src.startsWith("/api/voices/")) {
        const r = await fetch(src);
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "That sample didn't load.");
        url = URL.createObjectURL(await r.blob());
      }
      const audio = (playing = new Audio(url));
      audio.onended = audio.onpause = () => setCurrent((c) => (c === src ? null : c));
      await audio.play();
    } catch (e) {
      setCurrent(null);
      if ((e as Error).name !== "AbortError") store.getState().toast(messageOf(e), "error");
    }
    setLoading(false);
  };
  return { current, loading, toggle };
}

export function PlayButton({ player, src, label }: { player: ReturnType<typeof usePlayer>; src: string; label: string }) {
  const on = player.current === src;
  return (
    <button type="button" aria-label={on ? `Stop ${label}` : `Play ${label}`} onClick={() => void player.toggle(src)} className={clsx("grid size-9 shrink-0 place-items-center rounded-full border border-line-strong", on ? "nova" : "hover:border-accent", on && player.loading && "animate-pulse")}>
      {on ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="translate-x-px" />}
    </button>
  );
}

export function useSpeechModels() {
  const all = useApp((s) => s.mediaModels);
  const plan = useApp((s) => s.plan);
  const models = all.filter((m) => m.ready && m.tasks.includes("speech")).sort((a, b) => a.rank - b.rank || a.sort - b.sort);
  return { models, best: eligible(all, "speech", plan)[0] as MediaModelOption | undefined, plan };
}

/** The whole voice library, with real samples from the connected provider. */
export function VoiceLibrary({ value, onPick, extra }: { value?: VoiceChoice; onPick: (v: VoiceChoice) => void; extra?: Cast | null }) {
  const store = useAppStore();
  const { models, best, plan } = useSpeechModels();
  const [modelId, setModelId] = useState(value?.model ?? best?.id ?? models[0]?.id);
  const model = models.find((m) => m.id === modelId) ?? best ?? models[0];
  const [live, setLive] = useState<{ model: string; voices: Voice[] }>({ model: "", voices: [] });
  const [category, setCategory] = useState<VoiceCategory | "all" | "mine">("all");
  const [q, setQ] = useState("");
  const player = usePlayer();
  const needsLive = model?.options.voices === "eleven";
  useEffect(() => {
    if (needsLive && live.model !== model.id) api<{ voices: Voice[] }>(`/api/voices?model=${model.id}`).then((r) => setLive({ model: model.id, voices: r.voices }), () => {});
  }, [needsLive, model?.id, live.model]);
  if (!model) return null;
  const words = q.trim().toLowerCase();
  const list = VOICES.filter((v) => (category === "all" || v.category === category) && (!words || `${v.name} ${v.description} ${v.accent} ${v.age} ${VOICE_CATEGORIES[v.category]}`.toLowerCase().includes(words)));
  const choose = (v: VoiceProfile) => {
    if (v.rank > plan.rank || model.rank > plan.rank) return store.getState().set({ upgrade: { what: v.rank > plan.rank ? `The voice ${v.name}` : model.name, gain: v.description, rank: Math.max(v.rank, model.rank) } });
    const voice = baseVoice(v, model, live.voices);
    if (!voice) return store.getState().toast(`${v.name} isn't in this site's voice account. Pick another voice or model.`, "error");
    onPick(fromProfile(v, model, voice));
  };
  const mine = [
    ...(extra?.characters ?? []).map((c) => ({ key: c.id, name: c.name, about: `Saved character${c.voice_name ? `, voiced by ${c.voice_name}` : ""}`, choice: choiceOf(c) })),
    ...(extra?.designed ?? []).map((d) => ({ key: d.id, name: d.name, about: d.description, choice: { model: d.model_id, voice: d.voice, voiceName: d.name, directions: "", emotion: "", speed: 1, pitch: 0, effect: "", pronunciations: [] } as VoiceChoice })),
  ];
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input type="search" aria-label="Search voices" placeholder="Search voices" className="field min-w-48 flex-1" value={q} onChange={(e) => setQ(e.target.value)} />
        <Choices label="Voice model" value={model.id} options={models.map((m) => m.id)} name={(id) => models.find((m) => m.id === id)!.name} rank={(id) => models.find((m) => m.id === id)!.rank} plan={plan.rank} onChange={setModelId} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Voice type">
        {(["all", ...(mine.length ? ["mine"] : []), ...Object.keys(VOICE_CATEGORIES)] as (typeof category)[]).map((c) => (
          <button key={c} type="button" aria-pressed={c === category} onClick={() => setCategory(c)} className={clsx("h-8 rounded-full border px-3 text-sm", c === category ? "border-accent bg-accent-soft" : "border-line text-ink-2 hover:text-ink")}>
            {c === "all" ? "All" : c === "mine" ? "Mine" : VOICE_CATEGORIES[c]}
          </button>
        ))}
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {category === "mine" &&
          mine.map((v) => (
            <li key={v.key}>
              <button type="button" onClick={() => onPick(v.choice)} className="w-full rounded-xl border border-line px-3 py-2.5 text-left hover:border-accent">
                <span className="block font-medium">{v.name}</span>
                <span className="line-clamp-1 text-sm text-ink-2">{v.about}</span>
              </button>
            </li>
          ))}
        {category !== "mine" &&
          list.map((v) => {
            const on = value?.voiceName === v.name;
            return (
              <li key={v.id} className={clsx("flex items-center gap-3 rounded-xl border px-3 py-2.5", on ? "border-accent bg-accent-soft" : "border-line")}>
                <PlayButton player={player} label={v.name} src={`/api/voices/preview?voice=${v.id}&model=${model.id}`} />
                <button type="button" onClick={() => choose(v)} aria-label={`Use ${v.name}`} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {v.name} <span className="text-sm font-normal text-ink-3">{VOICE_CATEGORIES[v.category]}{v.accent !== "Neutral" && `, ${v.accent}`}</span>
                    </span>
                    <span className="line-clamp-1 text-sm text-ink-2">{v.description}</span>
                  </span>
                  {on ? <Check size={16} className="text-accent" /> : v.rank > plan.rank ? <span className="flex items-center gap-1 text-xs text-ink-3"><Lock size={12} /> {RANK_NAMES[v.rank]}</span> : null}
                </button>
              </li>
            );
          })}
      </ul>
      {category !== "mine" && !list.length && <p className="py-8 text-center text-ink-3">No voice matches that.</p>}
      <p className="mt-4 text-sm text-ink-3">Every voice is an original performance by a licensed stock voice. The young-sounding ones are performed by adult voices, and none copies a real person. Samples use your chosen model.</p>
    </div>
  );
}

export function VoiceButton({ value, onChange, cast, label = "Voice", disabled }: { value?: VoiceChoice; onChange: (v: VoiceChoice) => void; cast?: Cast | null; label?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => setOpen(true)} aria-label={`${label}: ${value?.voiceName || "choose"}`}>
        {value?.voiceName || "Choose a voice"}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label} className="max-w-3xl">
        <VoiceLibrary value={value} extra={cast} onPick={(v) => (onChange(v), setOpen(false))} />
      </Dialog>
    </>
  );
}

const Range = ({ label, value, min, max, step, onChange, show }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show: string }) => (
  <label className="block text-sm">
    <span className="flex justify-between">
      <span className="font-medium">{label}</span> <span className="text-ink-2 tabular-nums">{show}</span>
    </span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-1.5 w-full" />
  </label>
);
export { Range };

/** Fine control over how a voice performs. Only offers what the chosen model takes. */
export function VoiceControls({ value, onChange, directions = true }: { value: VoiceChoice; onChange: (v: VoiceChoice) => void; directions?: boolean }) {
  const store = useAppStore();
  const plan = useApp((s) => s.plan);
  const model = useApp((s) => s.mediaModels.find((m) => m.id === value.model));
  const set = (p: Partial<VoiceChoice>) => onChange({ ...value, ...p });
  const canFeel = model?.options.directions || model?.options.tags;
  return (
    <div className="space-y-4">
      {canFeel ? (
        <div>
          <p className="mb-1.5 text-sm font-medium">Emotion</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Emotion">
            {["", ...EMOTIONS].map((e) => (
              <button
                key={e} type="button" aria-pressed={value.emotion === e}
                onClick={() => (e && !plan.features.includes("emotions") ? store.getState().set({ upgrade: { what: FEATURES.emotions.label, gain: FEATURES.emotions.gain, rank: 2 } }) : set({ emotion: e }))}
                className={clsx("h-8 rounded-full border px-3 text-sm capitalize", value.emotion === e ? "border-accent bg-accent-soft" : "border-line text-ink-2 hover:text-ink")}
              >
                {e || "Natural"}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-ink-3">{model?.name ?? "This model"} has no emotion controls.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Range label="Speed" value={value.speed} min={0.7} max={1.2} step={0.01} onChange={(speed) => set({ speed })} show={`${value.speed.toFixed(2)}×`} />
        <Range label="Pitch" value={value.pitch} min={-8} max={8} step={0.5} onChange={(pitch) => set({ pitch })} show={value.pitch > 0 ? `+${value.pitch}` : String(value.pitch)} />
      </div>
      <Field label="Effect">
        {(p) => (
          <select {...p} className="field" value={value.effect} onChange={(e) => set({ effect: e.target.value })}>
            {Object.entries(EFFECT_NAMES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        )}
      </Field>
      {directions && model?.options.directions && (
        <Field label="Performance notes" hint="How they talk: age, accent, energy, habits.">
          {(p) => <textarea {...p} className="field min-h-20" maxLength={600} value={value.directions} onChange={(e) => set({ directions: e.target.value })} />}
        </Field>
      )}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-sm font-medium">Pronunciation</p>
          <Button variant="ghost" size="sm" onClick={() => set({ pronunciations: [...value.pronunciations, { from: "", to: "" }] })}>
            <Plus size={14} /> Add a word
          </Button>
        </div>
        {value.pronunciations.map((w, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <input aria-label="Word" placeholder="Word" className="field" maxLength={60} value={w.from} onChange={(e) => set({ pronunciations: value.pronunciations.map((x, k) => (k === i ? { ...x, from: e.target.value } : x)) })} />
            <span className="text-sm text-ink-3">as</span>
            <input aria-label="Say it like" placeholder="Say it like" className="field" maxLength={60} value={w.to} onChange={(e) => set({ pronunciations: value.pronunciations.map((x, k) => (k === i ? { ...x, to: e.target.value } : x)) })} />
            <IconButton label="Remove word" onClick={() => set({ pronunciations: value.pronunciations.filter((_, k) => k !== i) })}>
              <Trash2 size={15} />
            </IconButton>
          </div>
        ))}
      </div>
    </div>
  );
}
