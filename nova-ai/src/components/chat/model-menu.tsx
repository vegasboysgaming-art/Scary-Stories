"use client";

import { ChevronDown, Gauge } from "lucide-react";
import { Menu } from "@/components/ui";
import type { Effort } from "@/lib/types";
import { useApp, useAppStore } from "@/store/app";

const EFFORT: { value: Effort; label: string; detail: string }[] = [
  { value: "low", label: "Quick", detail: "Answers fast, thinks briefly" },
  { value: "medium", label: "Balanced", detail: "Right for most things" },
  { value: "high", label: "Deep", detail: "Thinks longer on hard problems" },
];

const trigger = "flex h-9 items-center gap-1 rounded-lg px-2 text-[15px] text-ink-2 hover:bg-ink/8 hover:text-ink";

export function useModel() {
  return useApp((s) => s.models.find((m) => m.id === s.modelId) ?? s.models[0]);
}

export function ModelMenu() {
  const store = useAppStore();
  const models = useApp((s) => s.models);
  const model = useModel();
  if (!model) return null;
  return (
    <Menu
      label="Model"
      width={300}
      trigger={(p) => (
        <button {...p} type="button" className={`${trigger} min-w-0`} aria-label={`Model: ${model.name}`}>
          <span className="truncate font-medium text-ink">{model.name}</span>
          <ChevronDown size={15} className="shrink-0" />
        </button>
      )}
      items={models.map((m) => ({
        label: m.name,
        detail: m.description || undefined,
        selected: m.id === model.id,
        onSelect: () => store.getState().set({ modelId: m.id }),
      }))}
    />
  );
}

export function EffortMenu() {
  const store = useAppStore();
  const effort = useApp((s) => s.effort);
  const model = useModel();
  if (!model?.effort) return null;
  const current = EFFORT.find((e) => e.value === effort)!;
  return (
    <Menu
      label="Thinking"
      align="end"
      width={260}
      trigger={(p) => (
        <button {...p} type="button" className={trigger} aria-label={`Thinking: ${current.label}`}>
          <Gauge size={18} className="sm:hidden" />
          <span className="max-sm:hidden">{current.label}</span>
          <ChevronDown size={15} className="max-sm:hidden" />
        </button>
      )}
      items={EFFORT.map((e) => ({
        label: e.label,
        detail: e.detail,
        selected: e.value === effort,
        onSelect: () => store.getState().set({ effort: e.value }),
      }))}
    />
  );
}
