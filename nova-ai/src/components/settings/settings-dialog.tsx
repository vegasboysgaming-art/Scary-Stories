"use client";

import clsx from "clsx";
import { Bookmark, CreditCard, Link2, SlidersHorizontal, UserRound, WandSparkles, X } from "lucide-react";
import { Dialog, IconButton } from "@/components/ui";
import { useApp, useAppStore, type SettingsTab } from "@/store/app";
import { AccountTab } from "./account-tab";
import { GeneralTab } from "./general-tab";
import { MemoryTab } from "./memory-tab";
import { PersonalTab } from "./personal-tab";
import { PlanTab } from "./plan-tab";
import { SharedTab } from "./shared-tab";

const TABS: { id: SettingsTab; label: string; icon: typeof Bookmark; panel: () => React.ReactNode }[] = [
  { id: "general", label: "General", icon: SlidersHorizontal, panel: () => <GeneralTab /> },
  { id: "personal", label: "Personalize", icon: WandSparkles, panel: () => <PersonalTab /> },
  { id: "memory", label: "Memory", icon: Bookmark, panel: () => <MemoryTab /> },
  { id: "shared", label: "Shared links", icon: Link2, panel: () => <SharedTab /> },
  { id: "plan", label: "Plan", icon: CreditCard, panel: () => <PlanTab /> },
  { id: "account", label: "Account", icon: UserRound, panel: () => <AccountTab /> },
];

export function SettingsDialog() {
  const tab = useApp((s) => s.settings);
  const store = useAppStore();
  const set = store.getState().set;
  const current = TABS.find((t) => t.id === tab);
  return (
    <Dialog open={Boolean(tab)} onClose={() => set({ settings: null })} title="Settings" className="max-w-3xl" bare>
      <div className="flex h-[min(85dvh,640px)] flex-col sm:flex-row">
        <div className="shrink-0 border-line bg-panel max-sm:border-b sm:w-52 sm:border-r sm:p-3">
          <h2 className="font-display px-2 pb-3 text-lg font-semibold max-sm:hidden">Settings</h2>
          <div role="tablist" aria-label="Settings" className="flex gap-0.5 overflow-x-auto max-sm:mr-12 max-sm:p-2 sm:flex-col">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={t.id === tab}
                aria-controls="settings-panel"
                onClick={() => set({ settings: t.id })}
                className={clsx(
                  "flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-[15px]",
                  t.id === tab ? "bg-ink/9 font-medium" : "text-ink-2 hover:bg-ink/5 hover:text-ink",
                )}
              >
                <t.icon size={16} className="max-sm:hidden" /> {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="relative min-h-0 min-w-0 flex-1">
          <IconButton label="Close settings" onClick={() => set({ settings: null })} className="absolute top-3 right-3 z-10 max-sm:-top-11 max-sm:right-1.5">
            <X size={18} />
          </IconButton>
          <div role="tabpanel" id="settings-panel" aria-labelledby={`tab-${tab}`} className="h-full overflow-y-auto px-5 py-5 sm:px-7">
            <h3 className="font-display mb-3 pr-10 text-lg font-semibold">{current?.label}</h3>
            {current?.panel()}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
