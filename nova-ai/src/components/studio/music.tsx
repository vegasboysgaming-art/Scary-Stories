"use client";

import { useEffect, useState } from "react";
import { Button, Field, Switch } from "@/components/ui";
import { mediaUrl, useCreations, useGenerate } from "@/lib/creations";
import type { Creation } from "@/lib/types";
import { useWriter } from "@/lib/write";
import { Card, costFor, Empty, GenerateButton, ImprovePrompt, ModelPicker, NotSetUp, Page, useMediaSettings, useTask } from "./controls";
import { clock, CreationDialog, Pending } from "./media";

const STYLES = ["Lo-fi hip hop", "Orchestral", "Acoustic folk", "Synthwave", "Pop", "Jazz trio", "Ambient", "Rock", "Afrobeats", "Cinematic trailer", "Children’s song", "R&B"];
const MOODS = ["Hopeful", "Tense", "Warm", "Melancholy", "Playful", "Triumphant", "Dreamy", "Dark"];

export function MusicStudio({ query }: { query: Record<string, string | undefined> }) {
  const task = useTask("music");
  const settings = useMediaSettings(task);
  const [idea, setIdea] = useState(query.prompt ?? "");
  const [style, setStyle] = useState("");
  const [mood, setMood] = useState("");
  const [bpm, setBpm] = useState(0);
  const [instrumental, setInstrumental] = useState(true);
  const [lyrics, setLyrics] = useState("");
  const { generate, busy } = useGenerate();
  const { write, busy: writing } = useWriter();
  const library = useCreations({ kind: ["music"] });
  const [open, setOpen] = useState<Creation | null>(null);
  const needsLyrics = task.model?.options.lyrics === "required";
  useEffect(() => {
    const carried = sessionStorage.getItem("studio-idea");
    if (!carried) return;
    sessionStorage.removeItem("studio-idea");
    // Carried over from the home page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIdea(carried);
  }, []);
  const prompt = [idea.trim(), style && `Style: ${style}.`, mood && `Mood: ${mood.toLowerCase()}.`, bpm > 0 && `Tempo: ${bpm} BPM.`, instrumental && !needsLyrics && "Instrumental only, no vocals."].filter(Boolean).join(" ");
  const chips = (list: string[], value: string, set: (v: string) => void, label: string) => (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-1.5">{list.map((x) => <button key={x} type="button" aria-pressed={x === value} onClick={() => set(x === value ? "" : x)} className={`h-8 rounded-full border px-3 text-sm ${x === value ? "border-accent bg-accent-soft" : "border-line text-ink-2 hover:text-ink"}`}>{x}</button>)}</div>
    </div>
  );
  return (
    <Page title="Music Studio">
      <div className="grid gap-6 lg:grid-cols-[440px_1fr]">
        {!task.connected ? (
          <div><NotSetUp what="Music" /></div>
        ) : (
          <Card className="h-fit space-y-5">
            <Field label="What should it sound like?">{(p) => <textarea {...p} className="field min-h-28" maxLength={4000} placeholder="Slow piano that opens into strings, for the moment she finds the letter" value={idea} onChange={(e) => setIdea(e.target.value)} />}</Field>
            <ImprovePrompt value={idea} onChange={setIdea} about="a music model" />
            {chips(STYLES, style, setStyle, "Style")}
            {chips(MOODS, mood, setMood, "Mood")}
            <label className="block text-sm"><span className="flex justify-between"><span className="font-medium">Tempo</span><span className="text-ink-2">{bpm ? `${bpm} BPM` : "Any"}</span></span><input type="range" className="mt-1.5 w-full" min={0} max={200} step={5} value={bpm} onChange={(e) => setBpm(+e.target.value < 50 ? 0 : +e.target.value)} /></label>
            {!needsLyrics && <Switch label="Instrumental" description="No singing." checked={instrumental} onChange={setInstrumental} />}
            {(needsLyrics || !instrumental) && (
              <div>
                <Field label="Lyrics" hint={needsLyrics ? "This model sings, so it needs words." : "Leave this empty to let the model write them."}>{(p) => <textarea {...p} className="field min-h-36" maxLength={5000} value={lyrics} onChange={(e) => setLyrics(e.target.value)} />}</Field>
                <Button variant="ghost" size="sm" className="mt-1" busy={writing} disabled={!idea.trim()} onClick={async () => {
                  const r = await write({ tool: "document", messages: [{ role: "user", text: `Write original song lyrics with [Verse] and [Chorus] labels for this song: ${prompt}` }] });
                  if (r?.text) setLyrics(r.text.slice(0, 5000));
                }}>{writing ? "Writing…" : "Write lyrics for me"}</Button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5"><ModelPicker task={task} />{settings.controls}</div>
            <GenerateButton className="w-full" task={task} busy={busy} label="Make music" disabled={!idea.trim() || (needsLyrics && !lyrics.trim())} cost={costFor(task.model, settings)} onClick={async () => {
              const made = await generate({ model: task.model!.id, task: "music", prompt, duration: settings.duration, instrumental: needsLyrics ? undefined : instrumental, lyrics: needsLyrics || !instrumental ? lyrics.trim() || undefined : undefined, note: { title: idea.trim().slice(0, 200), style, mood, tempo: bpm } });
              if (made) library.add(made);
            }} />
          </Card>
        )}
        <div>
          {library.items?.length ? (
            <ul className="space-y-2">
              {library.items.map((c) => (
                <li key={c.id} className="rounded-2xl border border-line bg-raised p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <button type="button" onClick={() => setOpen(c)} className="min-w-0 truncate text-left font-medium hover:text-accent">{c.title}</button>
                    <span className="shrink-0 text-sm text-ink-3">{[c.params.style, clock(c.duration)].filter(Boolean).join(", ")}</span>
                  </div>
                  {c.status === "ready" ? <audio src={mediaUrl(c.id)} controls preload="none" className="h-10 w-full" /> : <div className="h-16"><Pending creation={c} /></div>}
                </li>
              ))}
            </ul>
          ) : library.items && <Empty title="Your tracks will appear here">Use them in films, or download them. Folders in My Creations keep projects apart.</Empty>}
          {library.more && <Button variant="secondary" className="mx-auto mt-3 block" onClick={library.loadMore}>Show more</Button>}
        </div>
      </div>
      <CreationDialog creation={open && (library.items?.find((c) => c.id === open.id) ?? null)} onClose={() => setOpen(null)} onChange={library.patch} onDelete={library.drop} onReuse={(c) => { setIdea(c.title); setOpen(null); }} />
    </Page>
  );
}
