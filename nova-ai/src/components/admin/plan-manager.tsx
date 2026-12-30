"use client";

import { useState } from "react";
import { Notice } from "@/components/auth/auth-shell";
import { Button, Dialog, Field, Switch } from "@/components/ui";
import { allowance, FEATURES } from "@/lib/plans";
import type { Plan, PlanFeature } from "@/lib/types";
import { useAdmin } from "./use-admin";

export function PlanManager({ plans, prices, stripe }: { plans: Plan[]; prices: Record<string, string | null>; stripe: boolean }) {
  const { busy, notice, run } = useAdmin();
  const [draft, setDraft] = useState<Plan | null>(null);
  const [pricing, setPricing] = useState<Plan | null>(null);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("usd");
  const change = (p: Partial<Plan>) => setDraft((d) => d && { ...d, ...p });
  const number = (key: "session_credits" | "week_credits" | "credits" | "storage_mb" | "max_output" | "max_batch" | "max_parallel" | "priority", label: string, hint?: string, empty = true, max?: number) => (
    <Field label={label} hint={hint}>{(p) => <input {...p} type="number" min={0} max={max} required={!empty} placeholder={empty ? "No limit" : undefined} className="field" value={draft![key] === null || Number.isNaN(draft![key]) ? "" : draft![key]!} onChange={(e) => change({ [key]: e.target.value === "" ? (empty ? null : NaN) : e.target.valueAsNumber })} />}</Field>
  );
  return (
    <>
      <h1 className="font-display mb-1 text-2xl font-semibold">Plans</h1>
      <p className="mb-5 max-w-2xl text-ink-2">No prices are filled in for you. A plan can be bought once it has a price and Stripe is connected. The server enforces everything set here.</p>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {!stripe && <p className="mb-5 rounded-xl border border-line-strong bg-raised px-4 py-3 text-ink-2">Stripe isn’t connected, so nothing can be sold yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET on the server first.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((p) => (
          <section key={p.id} aria-label={p.name} className="rounded-2xl border border-line bg-raised p-5">
            <div className="flex items-baseline justify-between gap-3"><h2 className="font-display text-lg font-semibold">{p.name}</h2><span className="text-sm text-ink-2">{p.id === "free" ? "Free" : (prices[p.id] ?? "No price")}{!p.enabled && ", hidden"}</span></div>
            <p className="text-[15px] text-ink-2">{p.description}</p>
            <p className="mt-3 text-[15px]">{allowance(p)}. {p.features.length} extra tools, {p.max_parallel} jobs at once</p>
            <div className="mt-4 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDraft(p)}>Edit {p.name}</Button>
              {p.id !== "free" && <Button size="sm" variant="secondary" disabled={!stripe} onClick={() => (setAmount(""), setPricing(p))}>{prices[p.id] ? "Change price" : "Set price"}</Button>}
            </div>
          </section>
        ))}
      </div>
      <Dialog open={pricing !== null} onClose={() => setPricing(null)} title={`Price for ${pricing?.name}`}>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(`/api/admin/plans/${pricing!.id}`, "PATCH", { price: { amount: Number(amount), currency, interval: "month" } }, `${pricing!.name} now has a price.`)) setPricing(null);
        }}>
          {notice?.tone === "error" && <Notice tone="error">{notice.text}</Notice>}
          <p className="text-ink-2">This makes a monthly price in your Stripe account. People already subscribed keep paying their old price.</p>
          <div className="grid grid-cols-[1fr_110px] gap-3">
            <Field label="Amount a month">{(p) => <input {...p} type="number" min={0.5} step={0.01} required className="field" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
            <Field label="Currency">{(p) => <select {...p} className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>{["usd", "eur", "gbp", "cad", "aud"].map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select>}</Field>
          </div>
          <Button type="submit" busy={busy} className="w-full">Create price</Button>
        </form>
      </Dialog>
      <Dialog open={draft !== null} onClose={() => setDraft(null)} title={`Edit ${draft?.name}`}>
        {draft && (
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const { name, description, session_credits, week_credits, credits, features, max_batch, max_parallel, priority, max_output, storage_mb, enabled } = draft;
            if (await run(`/api/admin/plans/${draft.id}`, "PATCH", { name, description, session_credits, week_credits, credits, features, max_batch, max_parallel, priority, max_output, storage_mb, ...(draft.id !== "free" && { enabled }) }, `${name} saved.`)) setDraft(null);
          }}>
            {notice?.tone === "error" && <Notice tone="error">{notice.text}</Notice>}
            <Field label="Name">{(p) => <input {...p} required maxLength={40} className="field" value={draft.name} onChange={(e) => change({ name: e.target.value })} />}</Field>
            <Field label="Description">{(p) => <input {...p} maxLength={200} className="field" value={draft.description} onChange={(e) => change({ description: e.target.value })} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              {number("session_credits", "Credits every 5 hours", "Starts with the first thing they use.")}
              {number("week_credits", "Credits a week")}
              {number("credits", "Credits a month", "Leave empty to use only the other two.")}
              {number("storage_mb", "Storage (MB)")}
              {number("max_output", "Longest reply (tokens)")}
              {number("max_batch", "Results at once", undefined, false, 4)}
              {number("max_parallel", "Jobs at the same time", undefined, false, 50)}
              {number("priority", "Place in the queue", "Higher goes first.", false, 1000)}
            </div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Tools included</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">{(Object.keys(FEATURES) as PlanFeature[]).map((f) => <label key={f} className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={draft.features.includes(f)} onChange={(e) => change({ features: e.target.checked ? [...draft.features, f] : draft.features.filter((x) => x !== f) })} /> {FEATURES[f].label}</label>)}</div>
            </fieldset>
            {draft.id !== "free" && <Switch label="Show this plan" checked={draft.enabled} onChange={(enabled) => change({ enabled })} />}
            <Button type="submit" busy={busy} className="w-full">Save</Button>
          </form>
        )}
      </Dialog>
    </>
  );
}
