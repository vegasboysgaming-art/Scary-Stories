"use client";

import { CircleCheck, Ellipsis, KeyRound, Pencil, Plug, Plus, Star, Trash2, Wrench } from "lucide-react";
import { useState } from "react";
import { Notice } from "@/components/auth/auth-shell";
import { Button, ConfirmDialog, Dialog, Field, IconButton, Menu, Switch } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { RANK_NAMES } from "@/lib/plans";
import type { ModelRow, Provider } from "@/lib/types";
import { useAdmin } from "./use-admin";

interface ProviderStatus {
  id: Provider;
  label: string;
  envVar: string;
  keyUrl: string;
  ready: boolean;
}
type Draft = Omit<ModelRow, "id"> & { id?: string };

const blank = (provider: Provider): Draft => ({
  provider,
  model_id: "",
  display_name: "",
  description: "",
  enabled: true,
  supports_vision: true,
  supports_tools: true,
  supports_effort: false,
  context_window: 128_000,
  max_output_tokens: 16_000,
  input_price: 0,
  output_price: 0,
  cache_read_price: 0,
  cache_write_price: 0,
  sort_order: 100,
  min_rank: 0,
});

export function ModelManager({
  models,
  providers,
  defaultModelId,
  utilityModelId,
}: {
  models: ModelRow[];
  providers: ProviderStatus[];
  defaultModelId: string | null;
  utilityModelId: string | null;
}) {
  const { busy, notice, setNotice, run } = useAdmin();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<ModelRow | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const status = new Map(providers.map((p) => [p.id, p]));

  const test = async (m: ModelRow) => {
    setTesting(m.id);
    setNotice(null);
    try {
      const result = await api<{ ok: boolean; message: string }>(`/api/admin/models/${m.id}`, { method: "POST" });
      setNotice({ tone: result.ok ? "info" : "error", text: `${m.display_name}: ${result.message}` });
    } catch (error) {
      setNotice({ tone: "error", text: messageOf(error) });
    }
    setTesting(null);
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Models</h1>
        <Button onClick={() => setDraft(blank(providers.find((p) => p.ready)?.id ?? "anthropic"))}>
          <Plus size={17} /> Add model
        </Button>
      </div>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className="overflow-x-auto rounded-2xl border border-line bg-raised">
        <table className="w-full text-[15px]">
          <thead className="text-left text-sm text-ink-2">
            <tr>
              <th className="px-4 py-2.5 font-medium">Model</th>
              <th className="px-4 py-2.5 font-medium max-md:hidden">Provider</th>
              <th className="px-4 py-2.5 text-right font-medium whitespace-nowrap max-md:hidden">In / out per 1M tokens</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="w-24">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => {
              const ready = status.get(m.provider)!.ready;
              return (
                <tr key={m.id} className="border-t border-line">
                  <td className="px-4 py-2.5">
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span className="font-medium">{m.display_name}</span>
                      {m.id === defaultModelId && <span className="rounded-md bg-accent-soft px-1.5 text-[13px] text-accent">Default</span>}
                      {m.id === utilityModelId && <span className="rounded-md bg-ink/8 px-1.5 text-[13px] text-ink-2">Titles and summaries</span>}
                    </span>
                    <span className="block font-mono text-[13px] text-ink-3">{m.model_id}</span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-2 max-md:hidden">{status.get(m.provider)!.label}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums max-md:hidden">
                    ${m.input_price.toFixed(2)} / ${m.output_price.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {!m.enabled ? (
                      <span className="text-ink-3">Off</span>
                    ) : ready ? (
                      <span className="flex items-center gap-1.5 text-accent">
                        <CircleCheck size={15} /> On
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-ember">
                        <KeyRound size={15} /> Needs a key
                      </span>
                    )}
                  </td>
                  <td className="pr-2">
                    <span className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" busy={testing !== null} onClick={() => test(m)}>
                        {testing === m.id ? "Testing…" : "Test"}
                      </Button>
                      <Menu
                        label={`Actions for ${m.display_name}`}
                        align="end"
                        width={250}
                        trigger={(p) => (
                          <IconButton {...p} label={`Actions for ${m.display_name}`} disabled={busy}>
                            <Ellipsis size={17} />
                          </IconButton>
                        )}
                        items={[
                          { label: "Edit", icon: <Pencil size={16} />, onSelect: () => setDraft(m) },
                          {
                            label: m.enabled ? "Turn off" : "Turn on",
                            icon: <Plug size={16} />,
                            onSelect: () => void run(`/api/admin/models/${m.id}`, "PATCH", { enabled: !m.enabled }, `${m.display_name} is ${m.enabled ? "off" : "on"}.`),
                          },
                          {
                            label: "Use as the default",
                            icon: <Star size={16} />,
                            onSelect: () => void run("/api/admin/settings", "PATCH", { default_model_id: m.id }, `${m.display_name} is now the default.`),
                          },
                          {
                            label: "Use for titles and summaries",
                            icon: <Wrench size={16} />,
                            onSelect: () => void run("/api/admin/settings", "PATCH", { utility_model_id: m.id }, `${m.display_name} now writes titles and summaries.`),
                          },
                          { label: "Delete", icon: <Trash2 size={16} />, danger: true, onSelect: () => setDeleting(m) },
                        ]}
                      />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!models.length && <p className="px-4 py-10 text-center text-ink-3">No models yet. Add one to start chatting.</p>}
      </div>

      <h2 className="font-display mt-8 mb-2.5 text-lg font-semibold">Providers</h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
        {providers.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
            <span>
              <span className="font-medium">{p.label}</span>
              <span className="block font-mono text-[13px] text-ink-3">{p.envVar}</span>
            </span>
            {p.ready ? (
              <span className="flex items-center gap-1.5 text-[15px] text-accent">
                <CircleCheck size={15} /> Key set
              </span>
            ) : p.keyUrl ? (
              <a href={p.keyUrl} target="_blank" rel="noreferrer" className="text-[15px] text-accent underline underline-offset-3">
                Get a key
              </a>
            ) : (
              <span className="text-[15px] text-ink-3">Not set</span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-ink-3">
        Keys are read from the server’s environment variables and are never stored in the database or shown here. Restart the server after changing one.
      </p>

      <Dialog open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? "Edit model" : "Add a model"} className="max-w-xl">
        {draft && (
          <ModelForm
            initial={draft}
            providers={providers}
            onSave={async (value) => {
              const { id, ...body } = value;
              return run(id ? `/api/admin/models/${id}` : "/api/admin/models", id ? "PATCH" : "POST", body, `${value.display_name} saved.`);
            }}
            error={notice?.tone === "error" ? notice.text : null}
            onClose={() => setDraft(null)}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this model?"
        body={<p>{deleting?.display_name} will disappear from the model menu. Existing chats and usage history stay.</p>}
        action="Delete model"
        onConfirm={async () => void (await run(`/api/admin/models/${deleting!.id}`, "DELETE", undefined, `${deleting!.display_name} was deleted.`))}
      />
    </>
  );
}

function ModelForm({
  initial,
  providers,
  onSave,
  onClose,
  error,
}: {
  initial: Draft;
  providers: ProviderStatus[];
  onSave: (value: Omit<Draft, "created_at" | "updated_at">) => Promise<boolean>;
  onClose: () => void;
  error: string | null;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [offered, setOffered] = useState<{ id: string; name: string }[] | null>(null);
  const [lookup, setLookup] = useState<string | null>(null);
  const change = (patch: Partial<Draft>) => setValue((v) => ({ ...v, ...patch }));
  const provider = providers.find((p) => p.id === value.provider)!;

  const number = (key: "context_window" | "max_output_tokens" | "input_price" | "output_price" | "cache_read_price" | "cache_write_price" | "sort_order", label: string, step = 1) => (
    <Field label={label}>
      {(p) => (
        <input {...p} type="number" min={0} step={step} required className="field" value={Number.isNaN(value[key]) ? "" : value[key]} onChange={(e) => change({ [key]: e.target.valueAsNumber })} />
      )}
    </Field>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        // Send only editable columns; the row also carries timestamps.
        const { id, provider, model_id, display_name, description, enabled, supports_vision, supports_tools, supports_effort, context_window, max_output_tokens, input_price, output_price, cache_read_price, cache_write_price, sort_order, min_rank } = value;
        const saved = await onSave({ id, provider, model_id, display_name, description, enabled, supports_vision, supports_tools, supports_effort, context_window, max_output_tokens, input_price, output_price, cache_read_price, cache_write_price, sort_order, min_rank });
        setBusy(false);
        if (saved) onClose();
      }}
    >
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="Provider" hint={provider.ready ? undefined : `Set ${provider.envVar} on the server to use this provider.`}>
        {(p) => (
          <select
            {...p}
            className="field"
            value={value.provider}
            onChange={(e) => {
              setOffered(null);
              setLookup(null);
              change({ provider: e.target.value as Provider });
            }}
          >
            {providers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Model ID" hint={lookup ?? "Exactly as the provider writes it."}>
        {(p) => (
          <span className="flex gap-2">
            <input {...p} required list="offered-models" autoComplete="off" spellCheck={false} className="field font-mono" value={value.model_id} onChange={(e) => change({ model_id: e.target.value })} />
            <Button
              variant="secondary"
              disabled={!provider.ready}
              onClick={async () => {
                setLookup("Looking up models…");
                try {
                  const { models } = await api<{ models: { id: string; name: string }[] }>(`/api/admin/providers/${value.provider}`);
                  setOffered(models);
                  setLookup(`Models found: ${models.length}. Click the box to choose one.`);
                } catch (e) {
                  setLookup(messageOf(e));
                }
              }}
            >
              Look up
            </Button>
            <datalist id="offered-models">
              {offered?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </datalist>
          </span>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name people see">
          {(p) => <input {...p} required maxLength={80} className="field" value={value.display_name} onChange={(e) => change({ display_name: e.target.value })} />}
        </Field>
        <Field label="Short description">
          {(p) => <input {...p} maxLength={200} className="field" value={value.description} onChange={(e) => change({ description: e.target.value })} />}
        </Field>
        {number("input_price", "Input price ($ per 1M tokens)", 0.0001)}
        {number("output_price", "Output price ($ per 1M tokens)", 0.0001)}
        {number("cache_read_price", "Cached input price", 0.0001)}
        {number("cache_write_price", "Cache write price", 0.0001)}
        {number("context_window", "Context window (tokens)")}
        {number("max_output_tokens", "Longest reply (tokens)")}
      </div>
      <div className="divide-y divide-line border-y border-line">
        <Switch label="Can view images" checked={value.supports_vision} onChange={(v) => change({ supports_vision: v })} />
        <Switch label="Can use tools" description="Needed for memory and web search." checked={value.supports_tools} onChange={(v) => change({ supports_tools: v })} />
        <Switch label="Adjustable thinking" description="Turn on only for reasoning models that accept an effort level." checked={value.supports_effort} onChange={(v) => change({ supports_effort: v })} />
        <Switch label="Show in the model menu" checked={value.enabled} onChange={(v) => change({ enabled: v })} />
      </div>
      <div className="flex items-end justify-between gap-4">
        <span className="flex gap-3">
          <div className="w-32">{number("sort_order", "Menu position")}</div>
          <Field label="Starts at">
            {(p) => (
              <select {...p} className="field" value={value.min_rank} onChange={(e) => change({ min_rank: Number(e.target.value) })}>
                {RANK_NAMES.map((n, i) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </span>
        <span className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            Save model
          </Button>
        </span>
      </div>
    </form>
  );
}
