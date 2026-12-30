"use client";

import { useState } from "react";
import { Button, buttonClass, ConfirmDialog, Field } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import { goTo, useApp, useAppStore } from "@/store/app";

export function AccountTab() {
  const store = useAppStore();
  const profile = useApp((s) => s.profile);
  const toast = useApp((s) => s.toast);
  const [email, setEmail] = useState(profile.email);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"chats" | "account" | null>(null);

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    try {
      await work();
    } catch (error) {
      toast(messageOf(error), "error");
    }
    setBusy(null);
  };
  const line = "flex flex-wrap items-center justify-between gap-3 py-3.5";

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("email", async () => {
            const { error } = await createClient().auth.updateUser(
              { email },
              { emailRedirectTo: `${window.location.origin}/auth/callback?next=/home` },
            );
            if (error) throw error;
            toast("Check your inbox to confirm the change.");
          });
        }}
      >
        <Field label="Email" hint="We'll email a confirmation link before anything changes.">
          {(p) => (
            <span className="flex gap-2">
              <input {...p} type="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button type="submit" variant="secondary" busy={busy === "email"} disabled={email.trim() === profile.email || !email.trim()}>
                Change
              </Button>
            </span>
          )}
        </Field>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("password", async () => {
            const auth = createClient().auth;
            const { error } = await auth.updateUser({ password });
            if (error) throw error;
            await auth.signOut({ scope: "others" });
            setPassword("");
            toast("Password changed. Other devices have been signed out.");
          });
        }}
      >
        <Field label="New password" hint="At least 8 characters.">
          {(p) => (
            <span className="flex gap-2">
              <input {...p} type="password" minLength={8} required autoComplete="new-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button type="submit" variant="secondary" busy={busy === "password"} disabled={password.length < 8}>
                Change
              </Button>
            </span>
          )}
        </Field>
      </form>
      <div className="divide-y divide-line border-y border-line">
        <div className={line}>
          <span>
            <span className="block font-medium">Download your data</span>
            <span className="block text-sm text-ink-2">Chats, memories and settings in one file.</span>
          </span>
          <a href="/api/export" download className={buttonClass("secondary", "sm")}>
            Download
          </a>
        </div>
        <div className={line}>
          <span>
            <span className="block font-medium">Sign out everywhere</span>
            <span className="block text-sm text-ink-2">Ends every session, including this one.</span>
          </span>
          <Button
            size="sm"
            variant="secondary"
            busy={busy === "signout"}
            onClick={() =>
              run("signout", async () => {
                const { error } = await createClient().auth.signOut({ scope: "global" });
                if (error) throw error;
                window.location.href = "/login";
              })
            }
          >
            Sign out
          </Button>
        </div>
        <div className={line}>
          <span>
            <span className="block font-medium">Delete all chats</span>
            <span className="block text-sm text-ink-2">Also deletes uploaded files and shared links.</span>
          </span>
          <Button size="sm" variant="danger" onClick={() => setConfirming("chats")}>
            Delete chats
          </Button>
        </div>
        <div className={line}>
          <span>
            <span className="block font-medium">Delete account</span>
            <span className="block text-sm text-ink-2">Removes your account and everything in it.</span>
          </span>
          <Button size="sm" variant="danger" onClick={() => setConfirming("account")}>
            Delete account
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirming === "chats"}
        onClose={() => setConfirming(null)}
        title="Delete all chats?"
        body={<p>Every chat, uploaded file and shared link will be deleted for good. Your memories and settings stay.</p>}
        action="Delete all chats"
        onConfirm={() =>
          run("chats", async () => {
            for (const id of Object.keys(store.getState().chats)) store.getState().stop(id);
            await api("/api/conversations", { method: "DELETE" });
            store.getState().set({ conversations: [], chats: {}, more: false, settings: null });
            goTo("/chat");
            toast("All chats deleted");
          })
        }
      />
      <ConfirmDialog
        open={confirming === "account"}
        onClose={() => setConfirming(null)}
        title="Delete your account?"
        body={<p>Your account, chats, files, memories and shared links will be deleted right away. This can’t be undone.</p>}
        action="Delete account"
        typeToConfirm="delete"
        onConfirm={() =>
          run("account", async () => {
            await api("/api/account", { method: "DELETE" });
            window.location.href = "/";
          })
        }
      />
    </div>
  );
}
