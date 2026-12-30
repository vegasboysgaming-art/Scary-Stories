"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { fullDate } from "@/lib/format";
import type { PlanStatus } from "@/lib/types";
import { useApp, useAppStore } from "@/store/app";

export function PlanTab() {
  const store = useAppStore();
  const plan = useApp((s) => s.plan);
  /** Undefined until loaded; null when subscriptions aren't set up. */
  const [price, setPrice] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ plan: PlanStatus; price: string | null }>("/api/billing")
      .then((r) => {
        store.getState().set({ plan: r.plan });
        setPrice(r.price);
      })
      .catch(() => setPrice(null));
  }, [store]);

  const go = async (path: string) => {
    setBusy(true);
    try {
      window.location.href = (await api<{ url: string }>(path, { method: "POST" })).url;
    } catch (error) {
      store.getState().toast(messageOf(error), "error");
      setBusy(false);
    }
  };

  const pro = plan.plan === "pro";
  const percent = plan.limit === null ? 0 : plan.limit === 0 ? 100 : Math.min(100, Math.round((plan.used / plan.limit) * 100));
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line p-4">
        <p className="flex items-baseline justify-between gap-3">
          <span className="font-display text-lg font-semibold">{pro ? "Pro" : "Free"}</span>
          <span className="text-sm text-ink-2">{plan.limit === null ? "No limit" : `${percent}% used`}</span>
        </p>
        {plan.limit !== null && (
          <div role="meter" aria-label="Allowance used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-3 h-2 overflow-hidden rounded-full bg-ink/10">
            <div className={`h-full rounded-full ${percent >= 90 ? "bg-ember" : "bg-accent"}`} style={{ width: `${percent}%` }} />
          </div>
        )}
        <p className="mt-3 text-sm text-ink-2">
          {pro
            ? plan.complimentary
              ? "Pro was given to you by the site's administrator."
              : plan.cancels
                ? `Your subscription ends on ${fullDate(plan.period_end)}. You keep Pro until then.`
                : `Your allowance refills on ${fullDate(plan.period_end)}.`
            : "Your free allowance is enough to make one thing. It doesn't refill. Longer replies use more of it."}
        </p>
      </section>
      {plan.payment_problem && (
        <p role="alert" className="rounded-xl border border-ember/40 bg-ember-soft px-4 py-3 text-[15px]">
          Your last payment didn’t go through. Update your card to get Pro back.
        </p>
      )}
      {!pro && !plan.payment_problem && plan.limit !== null && (
        <section className="rounded-2xl border border-accent bg-accent-soft p-4">
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-display text-lg font-semibold">Pro</span>
            {price && <span className="font-medium">{price}</span>}
          </p>
          <p className="mt-1 text-[15px] text-ink-2">Keep creating with a much larger allowance that refills every billing period. Cancel any time.</p>
          <Button className="mt-4 w-full" busy={busy} disabled={!price} onClick={() => go("/api/billing/checkout")}>
            {price === null ? "Not available yet" : "Get Pro"}
          </Button>
        </section>
      )}
      {plan.has_billing && (pro ? !plan.complimentary : true) && (
        <Button variant="secondary" busy={busy} onClick={() => go("/api/billing/portal")}>
          Manage billing
        </Button>
      )}
    </div>
  );
}
