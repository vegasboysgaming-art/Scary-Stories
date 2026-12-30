"use client";

import clsx from "clsx";
import { novaVoice } from "@/lib/speech";
import { useEffect, useState } from "react";
import { Field } from "@/components/ui";
import { applyTheme, type Theme } from "@/lib/theme";
import { useApp, useAppStore } from "@/store/app";

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "Match device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function GeneralTab() {
  const store = useAppStore();
  const theme = useApp((s) => s.theme);
  const profile = useApp((s) => s.profile);
  const models = useApp((s) => s.models);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    // Chrome fills the list a moment after the page loads.
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  const language = typeof navigator === "undefined" ? "en" : navigator.language.split("-")[0];
  const recommended = typeof navigator === "undefined" ? undefined : novaVoice(voices, navigator.language || "en-US");
  const sorted = [...voices].sort((a, b) => Number(b.lang.startsWith(language)) - Number(a.lang.startsWith(language)));
  const save = (patch: Parameters<ReturnType<typeof store.getState>["updateProfile"]>[0]) =>
    store.getState().updateProfile(patch).catch(() => {});

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Appearance</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-panel p-1">
          {THEMES.map((t) => (
            <label
              key={t.value}
              className={clsx(
                "cursor-pointer rounded-lg py-1.5 text-center text-[15px] has-focus-visible:outline-2 has-focus-visible:outline-accent",
                theme === t.value ? "bg-raised font-medium shadow-sm ring-1 ring-line-strong" : "text-ink-2 hover:text-ink",
              )}
            >
              <input
                type="radio"
                name="theme"
                className="sr-only"
                checked={theme === t.value}
                onChange={() => {
                  applyTheme(t.value);
                  store.getState().set({ theme: t.value });
                }}
              />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Model for new chats" hint="You can still switch models at any point in a chat.">
        {(p) => (
          <select
            {...p}
            className="field"
            value={profile.default_model_id ?? ""}
            onChange={(e) => {
              const id = e.target.value || null;
              void save({ default_model_id: id });
              if (id) store.getState().set({ modelId: id });
            }}
          >
            <option value="">Recommended</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      {voices.length > 0 && (
        <Field label="Read-aloud voice" hint="Voices come from your device, so the list differs between devices.">
          {(p) => (
            <select {...p} className="field" value={profile.voice_uri} onChange={(e) => void save({ voice_uri: e.target.value })}>
              <option value="">Nova’s voice{recommended ? ` (${recommended.name})` : ""}</option>
              {sorted.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <div>
        <h4 className="mb-1.5 text-sm font-medium">Keyboard shortcuts</h4>
        <dl className="divide-y divide-line rounded-xl border border-line text-[15px]">
          {[
            ["Search chats", "Ctrl or ⌘ + K"],
            ["New chat", "Ctrl or ⌘ + Shift + O"],
            ["New line in a message", "Shift + Enter"],
            ["Stop a reply", "Esc"],
          ].map(([what, keys]) => (
            <div key={what} className="flex justify-between gap-4 px-3.5 py-2">
              <dt>{what}</dt>
              <dd className="text-ink-3">{keys}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
