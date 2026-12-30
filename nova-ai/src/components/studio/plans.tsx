"use client";

import clsx from "clsx";
import { Check, Minus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import { fullDate } from "@/lib/format";
import { allowance, FEATURES, LIMIT_NAMES, until,  rankFor, resolutionName } from "@/lib/plans";
import type { MediaKind, MediaModelOption, Offer, PlanFeature, PlanStatus } from "@/lib/types";
import { useStoreApp } from "@/lib/store-app";
import { useApp, useAppStore } from "@/store/app";
import { Page } from "./controls";

interface Invoice { id: string; date: string; status: string; url: string | null; amount: string }
export interface Billing { plan: PlanStatus; offers: Offer[]; invoices: Invoice[] }

export function useBilling() {
  const store = useAppStore();
  const [billing, setBilling] = useState<Billing | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    api<Billing>("/api/billing").then((b) => { setBilling(b); store.getState().set({ plan: b.plan, offers: b.offers }); }, (e) => store.getState().fail(e));
  }, [store]);
  const go = async (path: string, body?: unknown) => {
    setBusy(path + JSON.stringify(body ?? ""));
    try {
      location.href = (await api<{ url: string }>(path, { method: "POST", body })).url;
    } catch (e) {
      store.getState().fail(e);
      setBusy("");
    }
  };
  return { billing, busy, go };
}

export function Usage({ plan }: { plan: PlanStatus }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3"><span className="font-display text-lg font-semibold">{plan.plan_name}</span>{plan.limit === null && <span className="text-sm text-ink-2">No usage limits</span>}</p>
      {plan.limits.map((l) => {
        const percent = l.limit ? Math.min(100, Math.round((l.used / l.limit) * 100)) : 100;
        return (
          <div key={l.id} className="mt-3">
            <p className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{LIMIT_NAMES[l.id]}</span><span className="text-ink-2 tabular-nums">{percent}% used</span></p>
            <div role="meter" aria-label={LIMIT_NAMES[l.id]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink/10"><div className={clsx("h-full rounded-full", percent >= 90 ? "bg-ember" : "nova")} style={{ width: `${percent}%` }} /></div>
            <p className="mt-1 text-sm text-ink-3">{Math.max(0, l.limit - l.used).toLocaleString()} of {l.limit.toLocaleString()} credits left. {l.resets ? `Resets in ${until(l.resets)}.` : "Starts when you next make something."}</p>
          </div>
        );
      })}
      <p className="mt-2 text-sm text-ink-2">{plan.owner ? "This is your site. Every tool, model and size is open to you, with nothing to pay here." : plan.complimentary ? "Given to you by this site’s administrator." : plan.cancels ? `Your subscription ends on ${fullDate(plan.period_end)}. You keep ${plan.plan_name} until then.` : plan.has_billing && plan.rank > 0 && plan.period_end ? `Your plan renews on ${fullDate(plan.period_end)}.` : ""}</p>
      {plan.payment_problem && <p role="alert" className="mt-3 rounded-xl border border-ember/40 bg-ember-soft px-4 py-3">Your last payment didn’t go through. Update your card to get your plan back.</p>}
    </div>
  );
}

const KIND_NAMES: Record<MediaKind, string> = { image: "Images", video: "Video", audio: "Voices and sound", music: "Music" };
/** What a plan really gets from the connected models. Nothing is written by hand, so it can't promise what isn't there. */
function best(models: MediaModelOption[], kind: MediaKind, offer: Offer) {
  const mine = models.filter((m) => m.ready && m.kind === kind && m.rank <= offer.rank);
  if (!mine.length) return null;
  const sizes = mine.filter((m) => !m.tasks.some((t) => t.startsWith("upscale"))).flatMap((m) => (m.options.resolutions ?? []).filter((r) => /\d(p|K)$/i.test(r) && rankFor(m, { resolution: r }) <= offer.rank));
  const px = (r: string) => (/k$/i.test(r) ? Number.parseFloat(r) * 540 : Number.parseInt(r));
  const top = sizes.sort((a, b) => px(b) - px(a))[0];
  return { names: mine.map((m) => m.name), top };
}

export function Plans({ query }: { query: Record<string, string | undefined> }) {
  const store = useAppStore();
  const plan = useApp((s) => s.plan);
  const offers = useApp((s) => s.offers);
  const models = useApp((s) => s.mediaModels);
  const { billing, busy, go } = useBilling();
  const updated = query.plan === "updated";
  const start = plan.plan;
  const [changed, setChanged] = useState(false);
  // Stripe tells the server a moment after sending the person back.
  useEffect(() => {
    if (!updated) return;
    let tries = 0;
    const timer = setInterval(async () => {
      await store.getState().refreshPlan();
      if (store.getState().plan.plan !== "free" || ++tries > 12) {
        clearInterval(timer);
        setChanged(store.getState().plan.plan !== "free");
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [updated, store]);
  const features = (Object.keys(FEATURES) as PlanFeature[]).filter((f) => offers.some((o) => o.features.includes(f)));
  // Apple and Google only allow plans to be sold inside their apps through their own payment systems.
  const storeApp = useStoreApp();
  const paid = offers.some((o) => o.price);
  const kinds = (Object.keys(KIND_NAMES) as MediaKind[]).filter((k) => models.some((m) => m.ready && m.kind === k));
  return (
    <Page title="Plans" wide intro="Every plan makes real things. Higher ones add more credits, better models and more tools.">
      {updated && <p role="status" className="mb-5 rounded-xl border border-accent bg-accent-soft px-4 py-3">{changed || start !== "free" ? `You’re on ${plan.plan_name}. Thank you.` : "Thanks. Your payment is being confirmed; this page updates by itself."}</p>}
      <section className="mb-8 max-w-xl rounded-2xl border border-line bg-raised p-5"><Usage plan={plan} />{plan.has_billing && !storeApp && <Button variant="secondary" className="mt-4" busy={busy.startsWith("/api/billing/portal")} onClick={() => go("/api/billing/portal")}>Manage or cancel</Button>}</section>
      {!paid && !storeApp && !plan.owner && <p className="mb-5 rounded-xl border border-line-strong bg-raised px-4 py-3 text-ink-2">Payments aren’t set up on this site yet, so paid plans can’t be bought. Nobody is charged anything.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {offers.map((o) => {
          const mine = o.id === plan.plan;
          const below = offers.filter((x) => x.rank < o.rank).at(-1);
          const adds = o.features.filter((f) => !below?.features.includes(f));
          return (
            <section key={o.id} aria-label={o.name} className={clsx("flex flex-col rounded-2xl border bg-raised p-5", mine ? "border-accent" : "border-line")}>
              <div className="flex items-baseline justify-between"><h2 className="font-display text-xl font-semibold">{o.name}</h2>{mine && <span className="text-sm text-accent">Your plan</span>}</div>
              <p className="mt-1 min-h-12 text-[15px] text-ink-2">{o.description}</p>
              {!storeApp && <p className="mt-4 text-lg font-medium">{o.rank === 0 ? "Free" : (o.price ?? <span className="text-base text-ink-3">No price set yet</span>)}</p>}
              <p className="mt-1 text-sm text-ink-2">{allowance(o)}</p>
              <div className="my-4">
                {storeApp ? null : plan.owner || mine || o.rank === 0 ? <Button variant="secondary" className="w-full" disabled>{mine ? "Current plan" : "Included"}</Button> : plan.has_billing && !plan.complimentary && plan.rank > 0 ? (
                  <Button variant="secondary" className="w-full" disabled={!o.price} busy={busy.startsWith("/api/billing/portal")} onClick={() => go("/api/billing/portal")}>Switch to {o.name}</Button>
                ) : (
                  <Button className="w-full" variant={o.price ? "primary" : "secondary"} disabled={!o.price || !billing} busy={busy === `/api/billing/checkout${JSON.stringify({ plan: o.id })}`} onClick={() => go("/api/billing/checkout", { plan: o.id })}>{o.price ? `Get ${o.name}` : "Not available yet"}</Button>
                )}
              </div>
              <ul className="space-y-1.5 text-[15px]">
                {below && <li className="text-ink-2">Everything in {below.name}, plus</li>}
                {o.max_batch > (below?.max_batch ?? 1) && <li className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-accent" /> Up to {o.max_batch} at once</li>}
                {adds.map((f) => <li key={f} className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-accent" /> {FEATURES[f].label}</li>)}
                {o.storage_mb !== null && <li className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-accent" /> {(o.storage_mb / 1000).toLocaleString()} GB of storage</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <section className="mt-10 overflow-x-auto">
        <h2 className="font-display mb-3 text-xl font-semibold">Compare</h2>
        <table className="w-full min-w-[680px] text-left text-[15px]">
          <thead><tr className="border-b border-line-strong"><th className="py-2 pr-4 font-medium">What you get</th>{offers.map((o) => <th key={o.id} className="px-3 py-2 font-medium">{o.name}</th>)}</tr></thead>
          <tbody className="[&_td]:align-top [&_td]:px-3 [&_td]:py-2.5 [&_th]:py-2.5 [&_th]:pr-4 [&_th]:font-normal [&_tr]:border-b [&_tr]:border-line">
            {([["session_credits", "Credits every 5 hours"], ["week_credits", "Credits a week"], ["credits", "Credits a month"]] as const).filter(([key]) => offers.some((o) => o[key] !== null)).map(([key, label]) => <tr key={key}><th>{label}</th>{offers.map((o) => <td key={o.id} className="tabular-nums">{o[key]?.toLocaleString() ?? <Minus size={16} className="text-ink-3" aria-label="No limit of this kind" />}</td>)}</tr>)}
            <tr><th>Jobs at the same time</th>{offers.map((o) => <td key={o.id}>{o.max_parallel}</td>)}</tr>
            {kinds.map((k) => <tr key={k}><th>{KIND_NAMES[k]}</th>{offers.map((o) => { const b = best(models, k, o); return <td key={o.id}>{b ? <>{b.top && <span className="block font-medium">Up to {resolutionName(b.top)}</span>}<span className="text-sm text-ink-2">{b.names.length > 3 ? `${b.names.slice(-3).join(", ")} and ${b.names.length - 3} more` : b.names.join(", ")}</span></> : <Minus size={16} className="text-ink-3" aria-label="Not included" />}</td>; })}</tr>)}
            {features.map((f) => <tr key={f}><th>{FEATURES[f].label}<span className="block text-sm text-ink-3">{FEATURES[f].gain}</span></th>{offers.map((o) => <td key={o.id}>{o.features.includes(f) ? <Check size={17} className="text-accent" aria-label="Included" /> : <Minus size={16} className="text-ink-3" aria-label="Not included" />}</td>)}</tr>)}
          </tbody>
        </table>
        {!kinds.length && <p className="mt-3 text-sm text-ink-3">Models will be listed here once a provider is connected.</p>}
      </section>
      {billing && billing.invoices.length > 0 && (
        <section className="mt-10 max-w-2xl">
          <h2 className="font-display mb-3 text-xl font-semibold">Billing history</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">{billing.invoices.map((i) => <li key={i.id} className="flex items-center justify-between gap-4 px-4 py-3"><span>{fullDate(i.date)}</span><span className="text-ink-2 capitalize">{i.status}</span><span className="tabular-nums">{i.amount}</span>{i.url ? <a href={i.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Receipt</a> : <span />}</li>)}</ul>
        </section>
      )}
    </Page>
  );
}
