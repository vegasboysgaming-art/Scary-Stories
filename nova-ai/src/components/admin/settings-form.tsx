"use client";

import { useState } from "react";
import { Button, Field, Switch } from "@/components/ui";
import type { AppSettings } from "@/lib/types";
import { useAdmin } from "./use-admin";

const KEYS = [
  "signups_enabled", "maintenance_mode", "announcement", "default_model_id", "utility_model_id", "daily_message_limit",
  "per_minute_limit", "monthly_budget_usd", "free_tokens", "pro_tokens_monthly", "web_search_enabled", "uploads_enabled", "sharing_enabled", "memory_enabled",
  "system_prompt_extra",
] as const;

export function SettingsForm({ settings, models }: { settings: AppSettings; models: { id: string; name: string }[] }) {
  const pick = (s: AppSettings) => Object.fromEntries(KEYS.map((k) => [k, s[k]])) as unknown as AppSettings;
  const [saved, setSaved] = useState(() => pick(settings));
  const [form, setForm] = useState(() => pick(settings));
  const { busy, notice, run } = useAdmin();
  const change = (patch: Partial<AppSettings>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = KEYS.some((k) => form[k] !== saved[k]);
  const card = "rounded-2xl border border-line bg-raised p-5";

  const modelSelect = (key: "default_model_id" | "utility_model_id", label: string, hint: string) => (
    <Field label={label} hint={hint}>
      {(p) => (
        <select {...p} className="field" value={form[key] ?? ""} onChange={(e) => change({ [key]: e.target.value || null })}>
          <option value="">{key === "default_model_id" ? "First available" : "Same model as the chat"}</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
  const toggle = (key: "signups_enabled" | "maintenance_mode" | "web_search_enabled" | "uploads_enabled" | "sharing_enabled" | "memory_enabled", label: string, description: string) => (
    <Switch label={label} description={description} checked={form[key]} onChange={(v) => change({ [key]: v })} />
  );

  const allowance = (key: "free_tokens" | "pro_tokens_monthly", label: string, hint: string) => (
    <Field label={label} hint={hint}>
      {(p) => (
        <input {...p} type="number" min={0} step={1} placeholder="No limit" className="field" value={form[key] ?? ""} onChange={(e) => change({ [key]: e.target.value === "" ? null : e.target.valueAsNumber })} />
      )}
    </Field>
  );

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = Object.fromEntries(KEYS.filter((k) => form[k] !== saved[k]).map((k) => [k, form[k]]));
        if (await run("/api/admin/settings", "PATCH", patch, "Settings saved.")) setSaved(form);
      }}
    >
      <section className={card}>
        <h2 className="font-display mb-1 text-lg font-semibold">Access</h2>
        <div className="divide-y divide-line">
          {toggle("signups_enabled", "Allow new sign-ups", "Turning this off doesn't affect existing accounts.")}
          {toggle("maintenance_mode", "Maintenance mode", "Only administrators can send messages.")}
        </div>
        <div className="mt-3">
          <Field label="Announcement" hint="Shown above every chat. Leave empty to hide it.">
            {(p) => <input {...p} className="field" maxLength={300} value={form.announcement} onChange={(e) => change({ announcement: e.target.value })} />}
          </Field>
        </div>
      </section>
      <section className={card}>
        <h2 className="font-display mb-3 text-lg font-semibold">Limits and spending</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Messages per person per day">
            {(p) => (
              <input {...p} type="number" min={0} required className="field" value={Number.isNaN(form.daily_message_limit) ? "" : form.daily_message_limit} onChange={(e) => change({ daily_message_limit: e.target.valueAsNumber })} />
            )}
          </Field>
          <Field label="Messages per person per minute">
            {(p) => (
              <input {...p} type="number" min={1} required className="field" value={Number.isNaN(form.per_minute_limit) ? "" : form.per_minute_limit} onChange={(e) => change({ per_minute_limit: e.target.valueAsNumber })} />
            )}
          </Field>
          <Field label="Monthly budget (USD)">
            {(p) => (
              <input
                {...p}
                type="number"
                min={0}
                step={0.01}
                placeholder="No limit"
                className="field"
                value={form.monthly_budget_usd ?? ""}
                onChange={(e) => change({ monthly_budget_usd: e.target.value === "" ? null : e.target.valueAsNumber })}
              />
            )}
          </Field>
        </div>
        <p className="mt-3 text-sm text-ink-3">When the month’s estimated cost reaches the budget, new messages pause until the next month or until you raise it.</p>
      </section>
      <section className={card}>
        <h2 className="font-display mb-3 text-lg font-semibold">Free and Pro</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {allowance("free_tokens", "Free tokens per person", "Once, ever. About 3,000 is one solid piece of work.")}
          {allowance("pro_tokens_monthly", "Pro tokens per billing period", "1,000 tokens is roughly 750 words.")}
        </div>
        <p className="mt-3 text-sm text-ink-3">
          Counts what the model writes, including its thinking. A reply that crosses the limit is allowed to finish. Leave empty for no limit. Set the Pro price in Stripe.
        </p>
      </section>
      <section className={card}>
        <h2 className="font-display mb-3 text-lg font-semibold">Models</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {modelSelect("default_model_id", "Default model", "What new users start with.")}
          {modelSelect("utility_model_id", "Titles and summaries", "A small, cheap model is best here.")}
        </div>
      </section>
      <section className={card}>
        <h2 className="font-display mb-1 text-lg font-semibold">Features</h2>
        <div className="divide-y divide-line">
          {toggle("web_search_enabled", "Web search", "Anthropic and OpenAI charge about $10 per 1,000 searches.")}
          {toggle("uploads_enabled", "File uploads", "Images, PDFs, Word and text files up to 25 MB.")}
          {toggle("sharing_enabled", "Public share links", "Turning this off also hides links that already exist.")}
          {toggle("memory_enabled", "Memory", "Lets the assistant remember things across chats.")}
        </div>
      </section>
      <section className={card}>
        <Field label="Extra instructions for the assistant" hint="Added to the system prompt in every chat, for everyone.">
          {(p) => <textarea {...p} className="field min-h-32" maxLength={8000} value={form.system_prompt_extra} onChange={(e) => change({ system_prompt_extra: e.target.value })} />}
        </Field>
      </section>
      <div className="sticky bottom-0 -mx-1 flex items-center gap-4 bg-bg/95 px-1 py-3">
        <Button type="submit" busy={busy} disabled={!dirty}>
          Save changes
        </Button>
        {notice && (
          <p role="status" className={notice.tone === "error" ? "text-ember" : "text-ink-2"}>
            {notice.text}
          </p>
        )}
      </div>
    </form>
  );
}
