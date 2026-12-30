"use client";

import clsx from "clsx";
import { ChevronDown, Gem, KeyRound, Lock, Upload, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { Button, buttonClass, Dialog, IconButton, Menu } from "@/components/ui";
import { mediaUrl, useCreations, useUpload } from "@/lib/creations";
import { bestResolution, creditCost, eligible, FEATURES, hasFeature, RANK_NAMES, rankFor, resolutionName, TASK_FEATURE, type Choice } from "@/lib/plans";
import type { Creation, CreationKind, MediaModelOption, MediaTask } from "@/lib/types";
import { useWriter } from "@/lib/write";
import { useApp, useAppStore } from "@/store/app";
import { clock, CreationTile } from "./media";

export function Page({ title, intro, actions, children, wide }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="sky min-h-full">
      <div className={clsx("mx-auto px-4 py-6 sm:px-8 sm:py-8", wide ? "max-w-[1500px]" : "max-w-6xl")}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight">{title}</h1>
            {intro && <p className="mt-1 max-w-2xl text-ink-2">{intro}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <button
          key={t.id} type="button" role="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)}
          className={clsx("-mb-px h-10 shrink-0 border-b-2 px-3 text-[15px]", t.id === value ? "border-accent font-medium" : "border-transparent text-ink-2 hover:text-ink")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const Card = ({ children, className }: { children: ReactNode; className?: string }) => <section className={clsx("rounded-2xl border border-line bg-raised p-4 sm:p-5", className)}>{children}</section>;

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
    <p className="font-display text-lg font-semibold">{title}</p>
    {children && <div className="mx-auto mt-1.5 max-w-md text-ink-2">{children}</div>}
  </div>
);

export const Credits = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-1 tabular-nums">
    <Gem size={13} aria-hidden="true" /> {n.toLocaleString("en-US")}
    <span className="sr-only"> credits</span>
  </span>
);

/** Shown in place of a tool nobody has connected a provider for. */
export function NotSetUp({ what }: { what: string }) {
  const admin = useApp((s) => s.profile.role === "admin");
  return (
    <div className="flex gap-3 rounded-2xl border border-line-strong bg-raised p-5">
      <KeyRound size={20} className="mt-0.5 shrink-0 text-accent" />
      <div>
        <p className="font-medium">{what} isn’t connected yet</p>
        <p className="mt-1 text-[15px] text-ink-2">
          {admin ? (
            <>
              Add a provider’s key on the server to switch it on.{" "}
              <Link href="/admin/providers" className="text-accent underline">
                See which keys work
              </Link>
            </>
          ) : (
            "It needs a provider key from this site’s administrator. Nothing here is simulated, so there’s nothing to try until then."
          )}
        </p>
      </div>
    </div>
  );
}

/** What a tool can use right now: its models, whether the plan covers it, and the one that's picked. */
export function useTask(task: MediaTask) {
  const all = useApp((s) => s.mediaModels);
  const plan = useApp((s) => s.plan);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const models = all.filter((m) => m.ready && m.tasks.includes(task)).sort((a, b) => a.rank - b.rank || a.sort - b.sort);
  const model = models.find((m) => m.id === picked[task] && m.rank <= plan.rank) ?? eligible(all, task, plan)[0] ?? models[0];
  const feature = TASK_FEATURE[task];
  return { models, model: model as MediaModelOption | undefined, plan, connected: models.length > 0, allowed: hasFeature(plan, task), feature: feature && FEATURES[feature], pick: (id: string) => setPicked((p) => ({ ...p, [task]: id })) };
}
export type TaskState = ReturnType<typeof useTask>;

const chip = "flex h-9 items-center gap-1.5 rounded-lg border border-line bg-bg/60 px-2.5 text-sm hover:border-line-strong disabled:opacity-50";

/** Picks a model. Ones a plan doesn't cover stay visible, with the plan that has them. */
export function ModelPicker({ task }: { task: TaskState }) {
  const store = useAppStore();
  if (!task.model) return null;
  return (
    <Menu
      label="Model" width={330}
      trigger={(p) => (
        <button {...p} type="button" className={chip} aria-label={`Model: ${task.model!.name}`}>
          <span className="max-w-44 truncate">{task.model!.name}</span> <ChevronDown size={14} />
        </button>
      )}
      items={task.models.map((m) => {
        const locked = m.rank > task.plan.rank;
        return {
          label: m.name, detail: locked ? `Comes with ${RANK_NAMES[m.rank]}. ${m.description}` : m.description, icon: locked ? <Lock size={15} /> : undefined, selected: m.id === task.model!.id,
          onSelect: () => (locked ? store.getState().set({ upgrade: { what: m.name, gain: m.description, rank: m.rank } }) : task.pick(m.id)),
        };
      })}
    />
  );
}

/** A short list of settings a model really offers. Hidden when there's nothing to choose. */
export function Choices<T extends string | number>({
  label, value, options, onChange, name = String, rank, plan,
}: {
  label: string;
  value: T | undefined;
  options: readonly T[] | undefined;
  onChange: (v: T) => void;
  name?: (v: T) => string;
  /** The plan each option needs. */
  rank?: (v: T) => number;
  plan?: number;
}) {
  const store = useAppStore();
  if (!options?.length || value === undefined) return null;
  return (
    <Menu
      label={label} width={210}
      trigger={(p) => (
        <button {...p} type="button" className={chip} aria-label={`${label}: ${name(value)}`} disabled={options.length < 2}>
          {name(value)} {options.length > 1 && <ChevronDown size={14} />}
        </button>
      )}
      items={options.map((o) => {
        const needs = rank?.(o) ?? 0;
        const locked = needs > (plan ?? 99);
        return {
          label: name(o), selected: o === value, detail: locked ? `Comes with ${RANK_NAMES[needs]}` : undefined, icon: locked ? <Lock size={15} /> : undefined,
          onSelect: () => (locked ? store.getState().set({ upgrade: { what: `${name(o)} ${label.toLowerCase()}`, gain: "", rank: needs } }) : onChange(o)),
        };
      })}
    />
  );
}

/** Shape, size and length for a model, always something it accepts and the plan covers. */
export function useMediaSettings(task: TaskState, start: { aspect?: string } = {}) {
  const [want, setWant] = useState<Choice & { aspect?: string }>(start);
  const m = task.model;
  const rank = task.plan.rank;
  const resolutions = m?.options.resolutions;
  const okSize = want.resolution && resolutions?.includes(want.resolution) && rankFor(m!, { resolution: want.resolution }) <= rank;
  const resolution = okSize ? want.resolution : m && ((resolutions?.[Math.min(1, resolutions.length - 1)] && rankFor(m, { resolution: resolutions[Math.min(1, resolutions.length - 1)] }) <= rank && resolutions[Math.min(1, resolutions.length - 1)]) || bestResolution(m, rank) || resolutions?.[0]);
  const durations = m?.options.durations;
  const duration = want.duration && durations?.includes(want.duration) && rankFor(m!, { duration: want.duration }) <= rank ? want.duration : durations?.[0];
  const aspect = want.aspect && m?.options.aspects?.includes(want.aspect) ? want.aspect : m?.options.aspects?.[0];
  const controls = m && (
    <>
      <Choices label="Shape" value={aspect} options={m.options.aspects} onChange={(v) => setWant((w) => ({ ...w, aspect: v }))} />
      <Choices label="Quality" value={resolution} options={resolutions} name={resolutionName} rank={(v) => rankFor(m, { resolution: v })} plan={rank} onChange={(v) => setWant((w) => ({ ...w, resolution: v }))} />
      <Choices label="Length" value={duration} options={durations} name={(v) => (v >= 60 ? `${v / 60} min` : `${v} seconds`)} rank={(v) => rankFor(m, { duration: v })} plan={rank} onChange={(v) => setWant((w) => ({ ...w, duration: v }))} />
    </>
  );
  return { aspect, resolution, duration, controls, setWant };
}

export const costFor = (m: MediaModelOption | undefined, choice: Choice & { characters?: number; seconds?: number }) => (m ? creditCost(m, choice) : 0);

/** The one button that spends credits. It says how many first, and opens the upgrade screen when the plan doesn't cover the tool. */
export function GenerateButton({ task, cost, busy, disabled, label = "Generate", onClick, className }: { task?: TaskState; cost: number; busy?: boolean; disabled?: boolean; label?: string; onClick: () => void; className?: string }) {
  const store = useAppStore();
  const offers = useApp((s) => s.offers);
  if (task && !task.allowed) {
    const feature = task.feature!;
    const rank = offers.find((o) => o.features.some((f) => FEATURES[f] === feature))?.rank ?? 1;
    return (
      <Button className={className} onClick={() => store.getState().set({ upgrade: { what: feature.label, gain: feature.gain, rank } })}>
        <Lock size={15} /> Comes with {RANK_NAMES[rank]}
      </Button>
    );
  }
  return (
    <Button className={className} busy={busy} disabled={disabled} onClick={onClick}>
      {busy ? "Starting…" : label}
      {!busy && cost > 0 && (
        <span className="rounded-md bg-black/15 px-1.5 text-sm">
          <Credits n={cost} />
        </span>
      )}
    </Button>
  );
}

/** Rewrites a rough idea as a fuller prompt. The original can always be put back. */
export function ImprovePrompt({ value, onChange, about }: { value: string; onChange: (v: string) => void; about: string }) {
  const { write, busy } = useWriter();
  const [before, setBefore] = useState<string | null>(null);
  return (
    <>
      <button
        type="button" disabled={busy || value.trim().length < 3} className={chip}
        onClick={async () => {
          const result = await write({ tool: "prompt", messages: [{ role: "user", text: `This is a prompt for ${about}:\n\n${value.trim()}` }] });
          if (result?.text.trim()) {
            setBefore(value);
            onChange(result.text.trim());
          }
        }}
      >
        <Wand2 size={14} /> {busy ? "Improving…" : "Improve"}
      </button>
      {before !== null && (
        <button
          type="button" className="px-1 text-sm text-ink-2 underline hover:text-ink"
          onClick={() => {
            onChange(before);
            setBefore(null);
          }}
        >
          Undo
        </button>
      )}
    </>
  );
}

/** Chooses files from the library, or adds new ones. */
export function AssetPicker({ open, onClose, kinds, onPick, title = "Choose from your library", many }: { open: boolean; onClose: () => void; kinds: CreationKind[]; onPick: (list: Creation[]) => void; title?: string; many?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} className="max-w-3xl">
      <Picker kinds={kinds} many={many} onPick={(list) => (onPick(list), onClose())} />
    </Dialog>
  );
}
const accepts = (kinds: CreationKind[]) => kinds.flatMap((k) => (k === "image" ? ["image/png", "image/jpeg", "image/webp", "image/gif"] : k === "video" ? ["video/mp4", "video/webm", "video/quicktime"] : k === "audio" ? ["audio/*"] : [])).join(",");

function Picker({ kinds, onPick, many }: { kinds: CreationKind[]; onPick: (list: Creation[]) => void; many?: boolean }) {
  const [q, setQ] = useState("");
  const { items, more, loadMore } = useCreations({ kind: kinds, q });
  const { upload, busy } = useUpload();
  const file = useRef<HTMLInputElement>(null);
  const ready = items?.filter((c) => c.status === "ready") ?? [];
  return (
    <>
      <div className="mb-4 flex gap-2">
        <input type="search" aria-label="Search your library" placeholder="Search your library" className="field" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="secondary" busy={busy} onClick={() => file.current?.click()}>
          <Upload size={16} /> {busy ? "Uploading…" : "Upload"}
        </Button>
        <input
          ref={file} type="file" hidden multiple={many} accept={accepts(kinds)}
          onChange={async (e) => {
            const made = await upload([...(e.target.files ?? [])]);
            if (made.length) onPick(made);
          }}
        />
      </div>
      {ready.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ready.map((c) => (
            <CreationTile key={c.id} creation={c} square onOpen={() => onPick([c])} />
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-ink-3">{items ? "Nothing here yet. Upload a file to use it." : "Loading…"}</p>
      )}
      {more && (
        <Button variant="ghost" className="mt-3 w-full" onClick={loadMore}>
          Show more
        </Button>
      )}
    </>
  );
}

/** A slot for one file: click to choose, drop to add. */
export function FileSlot({ label, kinds, value, onChange, className }: { label: string; kinds: CreationKind[]; value: Creation | null; onChange: (c: Creation | null) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const { upload, busy } = useUpload();
  const id = useId();
  return (
    <div className={className}>
      <p id={id} className="mb-1.5 text-sm font-medium">
        {label}
      </p>
      <div
        className="relative overflow-hidden rounded-xl border border-dashed border-line-strong bg-bg/50"
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          e.preventDefault();
          const [made] = await upload([...e.dataTransfer.files].slice(0, 1));
          if (made) onChange(made);
        }}
      >
        {value ? (
          <>
            {value.mime?.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl(value.id)} alt={value.title} className="checker h-40 w-full object-contain" />
            ) : value.mime?.startsWith("video/") ? (
              <video src={mediaUrl(value.id)} controls playsInline preload="metadata" className="h-40 w-full bg-black" />
            ) : (
              <div className="p-3 pr-12">
                <p className="truncate text-sm">
                  {value.title} <span className="text-ink-3">{clock(value.duration)}</span>
                </p>
                <audio src={mediaUrl(value.id)} controls className="mt-2 h-9 w-full" />
              </div>
            )}
            <IconButton label={`Remove ${label.toLowerCase()}`} onClick={() => onChange(null)} className="absolute top-1.5 right-1.5 !size-7 bg-black/60 !text-white hover:bg-black/80">
              <X size={14} />
            </IconButton>
          </>
        ) : (
          <button type="button" aria-labelledby={id} onClick={() => setOpen(true)} className="flex h-28 w-full flex-col items-center justify-center gap-1.5 text-sm text-ink-2 hover:text-ink">
            <Upload size={18} /> {busy ? "Uploading…" : "Choose or drop a file"}
          </button>
        )}
      </div>
      <AssetPicker open={open} onClose={() => setOpen(false)} kinds={kinds} onPick={(l) => onChange(l[0])} title={label} />
    </div>
  );
}

export const linkButton = (variant: "primary" | "secondary" = "secondary") => buttonClass(variant);
export { chip };
