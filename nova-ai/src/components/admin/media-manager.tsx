"use client";

import { useState } from "react";
import { Notice } from "@/components/auth/auth-shell";
import { Button, Dialog, Field, Switch } from "@/components/ui";
import type { MediaModel } from "@/lib/media/types";
import { RANK_NAMES } from "@/lib/plans";
import { useAdmin } from "./use-admin";

type Row = MediaModel & { provider_name: string; connected: boolean };
const KINDS = [["image", "Images"], ["video", "Video"], ["audio", "Voices and sound"], ["music", "Music"]] as const;
const UNITS: Record<string, string> = { item: "each", second: "a second", "1k_characters": "per 1,000 characters", minute: "a minute" };

export function MediaManager({ models }: { models: Row[] }) {
  const { busy, notice, run } = useAdmin();
  const [draft, setDraft] = useState<Row | null>(null);
  const change = (p: Partial<Row>) => setDraft((d) => d && { ...d, ...p });
  const ranks = (value: number, set: (n: number) => void, props: object = {}) => (
    <select {...props} className="field" value={value} onChange={(e) => set(Number(e.target.value))}>
      {RANK_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
    </select>
  );
  const settings = draft ? [...new Set([...(draft.options.resolutions ?? []), ...Object.keys(draft.setting_ranks), ...Object.keys(draft.factors)])] : [];
  return (
    <>
      <h1 className="font-display mb-1 text-2xl font-semibold">Media models</h1>
      <p className="mb-5 max-w-2xl text-ink-2">Choose which plan each model starts at and what it costs in credits. The credits here are starting values, not provider prices: check them against what each provider charges you before selling plans.</p>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {KINDS.map(([kind, label]) => (
        <section key={kind} className="mb-8">
          <h2 className="font-display mb-2.5 text-lg font-semibold">{label}</h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-raised">
            <table className="w-full text-[15px]">
              <thead className="text-left text-sm text-ink-2"><tr><th className="px-4 py-2.5 font-medium">Model</th><th className="px-4 py-2.5 font-medium">Provider</th><th className="px-4 py-2.5 font-medium">Starts at</th><th className="px-4 py-2.5 font-medium">Credits</th><th className="px-4 py-2.5 font-medium">Your cost</th><th className="px-4 py-2.5 font-medium">Status</th><th /></tr></thead>
              <tbody>
                {models.filter((m) => m.kind === kind).map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="px-4 py-2.5 font-medium">{m.name}</td>
                    <td className="px-4 py-2.5 text-ink-2">{m.provider_name}</td>
                    <td className="px-4 py-2.5">{RANK_NAMES[m.min_rank] ?? m.min_rank}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{m.credits} {UNITS[m.unit] ?? m.unit}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{m.price_usd === null ? <span className="text-ink-3">Not entered</span> : `$${m.price_usd}`}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{!m.enabled ? "Off" : m.connected ? <span className="text-accent">On</span> : <span className="text-ink-3">Needs a key</span>}</td>
                    <td className="px-2 text-right"><Button variant="ghost" size="sm" aria-label={`Edit ${m.name}`} onClick={() => setDraft(m)}>Edit</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <Dialog open={draft !== null} onClose={() => setDraft(null)} title={draft?.name ?? ""}>
        {draft && (
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const { name, description, endpoints, enabled, price_usd, min_rank, setting_ranks, credits, factors } = draft;
            if (await run(`/api/admin/media/${draft.id}`, "PATCH", { name, description, endpoints, enabled, price_usd, min_rank, setting_ranks, credits, factors }, `${name} saved.`)) setDraft(null);
          }}>
            {notice?.tone === "error" && <Notice tone="error">{notice.text}</Notice>}
            <Switch label="Available to people" checked={draft.enabled} onChange={(enabled) => change({ enabled })} />
            <Field label="Name people see">{(p) => <input {...p} required maxLength={60} className="field" value={draft.name} onChange={(e) => change({ name: e.target.value })} />}</Field>
            <Field label="Short description">{(p) => <input {...p} maxLength={200} className="field" value={draft.description} onChange={(e) => change({ description: e.target.value })} />}</Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Starts at">{(p) => ranks(draft.min_rank, (min_rank) => change({ min_rank }), p)}</Field>
              <Field label={`Credits ${UNITS[draft.unit] ?? draft.unit}`}>{(p) => <input {...p} type="number" min={0} step="any" required className="field" value={Number.isNaN(draft.credits) ? "" : draft.credits} onChange={(e) => change({ credits: e.target.valueAsNumber })} />}</Field>
              <Field label="Your cost (USD)">{(p) => <input {...p} type="number" min={0} step="any" className="field" value={draft.price_usd ?? ""} onChange={(e) => change({ price_usd: e.target.value === "" ? null : e.target.valueAsNumber })} />}</Field>
            </div>
            {settings.length > 0 && (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">Settings that need a higher plan or cost more</legend>
                <div className="space-y-2">
                  {settings.map((s) => (
                    <div key={s} className="grid grid-cols-3 items-center gap-3">
                      <span className="text-sm">{/^\d+$/.test(s) ? `${s} seconds or longer` : s}</span>
                      {ranks(draft.setting_ranks[s] ?? 0, (n) => change({ setting_ranks: { ...draft.setting_ranks, [s]: n } }), { "aria-label": `Plan for ${s}` })}
                      <span className="flex items-center gap-1.5 text-sm"><input aria-label={`Cost multiplier for ${s}`} type="number" min={0} step="any" className="field" value={draft.factors[s] ?? 1} onChange={(e) => change({ factors: { ...draft.factors, [s]: e.target.valueAsNumber || 0 } })} /> times</span>
                    </div>
                  ))}
                </div>
              </fieldset>
            )}
            <details>
              <summary className="text-sm text-ink-2">Provider addresses</summary>
              <p className="my-2 text-sm text-ink-3">Change these when a provider renames or replaces a model.</p>
              <div className="space-y-2">{Object.entries(draft.endpoints).map(([task, value]) => <Field key={task} label={task.replace(/_/g, " ")}>{(p) => <input {...p} required className="field font-mono text-sm" value={value} onChange={(e) => change({ endpoints: { ...draft.endpoints, [task]: e.target.value } })} />}</Field>)}</div>
            </details>
            <Button type="submit" busy={busy} className="w-full">Save</Button>
          </form>
        )}
      </Dialog>
    </>
  );
}
