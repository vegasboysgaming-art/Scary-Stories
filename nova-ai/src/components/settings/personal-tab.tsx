"use client";

import { useState } from "react";
import { Button, Field, Switch } from "@/components/ui";
import { brand } from "@/config/brand";
import { useApp, useAppStore } from "@/store/app";

export function PersonalTab() {
  const store = useAppStore();
  const profile = useApp((s) => s.profile);
  const [form, setForm] = useState({
    display_name: profile.display_name,
    about_you: profile.about_you,
    response_style: profile.response_style,
  });
  const [busy, setBusy] = useState(false);
  const changed = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== profile[k]);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await store.getState().updateProfile(form);
          store.getState().toast("Saved. It applies from your next message.");
        } catch {
          // The store has already shown what went wrong.
        }
        setBusy(false);
      }}
    >
      <Field label={`What should ${brand.assistant} call you?`}>
        {(p) => (
          <input {...p} className="field" maxLength={80} autoComplete="given-name" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
        )}
      </Field>
      <div className="border-y border-line">
        <Switch
          label="Use custom instructions"
          description="Applies what you write below to every chat."
          checked={profile.instructions_enabled}
          onChange={(instructions_enabled) => void store.getState().updateProfile({ instructions_enabled }).catch(() => {})}
        />
      </div>
      <Field label={`What should ${brand.assistant} know about you?`}>
        {(p) => (
          <textarea
            {...p}
            className="field min-h-28"
            maxLength={3000}
            placeholder="I run a small bakery in Leeds. I'm comfortable with spreadsheets but not with code."
            value={form.about_you}
            onChange={(e) => setForm({ ...form, about_you: e.target.value })}
          />
        )}
      </Field>
      <Field label={`How should ${brand.assistant} respond?`}>
        {(p) => (
          <textarea
            {...p}
            className="field min-h-28"
            maxLength={3000}
            placeholder="Keep it brief and use British spelling. Tell me when you're unsure."
            value={form.response_style}
            onChange={(e) => setForm({ ...form, response_style: e.target.value })}
          />
        )}
      </Field>
      <Button type="submit" busy={busy} disabled={!changed}>
        Save
      </Button>
    </form>
  );
}
