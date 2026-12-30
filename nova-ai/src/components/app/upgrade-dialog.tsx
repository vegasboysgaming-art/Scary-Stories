"use client";

import { Check, Lock } from "lucide-react";
import { Button, Dialog } from "@/components/ui";
import { whole } from "@/lib/format";
import { FEATURES } from "@/lib/plans";
import { useStoreApp } from "@/lib/store-app";
import { goTo, useApp, useAppStore } from "@/store/app";

/** Says exactly what is locked, which plan has it and what else that plan adds. Nothing is bought from here. */
export function UpgradeDialog() {
  const store = useAppStore();
  const about = useApp((s) => s.upgrade);
  const offers = useApp((s) => s.offers);
  const plan = useApp((s) => s.plan);
  const storeApp = useStoreApp();
  const close = () => store.getState().set({ upgrade: null });
  const offer = about && offers.find((o) => o.rank >= about.rank && o.rank > plan.rank);
  const adds = offer ? offer.features.filter((f) => !plan.features.includes(f)) : [];
  return (
    <Dialog open={Boolean(about)} onClose={close} title={about?.credits ? "You need more credits" : "This comes with a higher plan"} className="max-w-lg">
      {about && (
        <>
          <div className="flex gap-3 rounded-xl border border-line bg-panel p-4">
            <Lock size={18} className="mt-0.5 shrink-0 text-accent" />
            <div>
              <p className="font-medium">{about.what}</p>
              {about.gain && <p className="mt-1 text-[15px] text-ink-2">{about.gain}</p>}
            </div>
          </div>
          {offer ? (
            <>
              <p className="mt-5 flex items-baseline justify-between gap-3">
                <span className="font-display text-xl font-semibold">{offer.name}</span>
                <span className="text-ink-2">{!storeApp && (offer.price ?? "Not on sale yet")}</span>
              </p>
              <ul className="mt-2 space-y-1.5 text-[15px] text-ink-2">
                <li className="flex gap-2">
                  <Check size={17} className="mt-0.5 shrink-0 text-accent" /> {offer.credits === null ? "Unlimited credits" : `${whole(offer.credits)} credits a month`}
                </li>
                {adds.slice(0, 6).map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check size={17} className="mt-0.5 shrink-0 text-accent" /> {FEATURES[f].label}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-ink-2">You’re already on the highest plan. Your credits refill at the start of the next period.</p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              Carry on with my plan
            </Button>
            <Button
              onClick={() => {
                close();
                goTo("/plans");
              }}
            >
              Compare plans
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
