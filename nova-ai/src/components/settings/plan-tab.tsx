"use client";

import { Usage, useBilling } from "@/components/studio/plans";
import { Button } from "@/components/ui";
import { useStoreApp } from "@/lib/store-app";
import { goTo, useApp, useAppStore } from "@/store/app";

export function PlanTab() {
  const store = useAppStore();
  const plan = useApp((s) => s.plan);
  const storeApp = useStoreApp();
  const { busy, go } = useBilling();
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line p-4">
        <Usage plan={plan} />
      </section>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            store.getState().set({ settings: null });
            goTo("/plans");
          }}
        >
          Compare plans
        </Button>
        {plan.has_billing && !storeApp && (
          <Button variant="secondary" busy={busy !== ""} onClick={() => go("/api/billing/portal")}>
            Manage or cancel
          </Button>
        )}
      </div>
    </div>
  );
}
