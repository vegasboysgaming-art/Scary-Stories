"use client";

import type { Provider } from "@supabase/supabase-js";
import Link from "next/link";
import { useState } from "react";
import { Button, Field } from "@/components/ui";
import { authMessage } from "@/lib/auth-errors";
import { useStoreApp } from "@/lib/store-app";
import { createClient } from "@/lib/supabase/client";
import { Notice } from "./auth-shell";

// Google refuses to sign people in inside an app's own window, so the phone apps use email.
const oauthProviders = (process.env.NEXT_PUBLIC_OAUTH_PROVIDERS ?? "")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter(Boolean);

const callback = (next: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

function SocialButtons({ next, onError }: { next: string; onError: (message: string) => void }) {
  const storeApp = useStoreApp();
  if (!oauthProviders.length || storeApp) return null;
  return (
    <>
      <div className="grid gap-2">
        {oauthProviders.map((provider) => (
          <Button
            key={provider}
            variant="secondary"
            className="w-full"
            onClick={async () => {
              const { error } = await createClient().auth.signInWithOAuth({
                provider: provider as Provider,
                options: { redirectTo: callback(next) },
              });
              if (error) onError(authMessage(error));
            }}
          >
            Continue with {provider === "github" ? "GitHub" : provider[0].toUpperCase() + provider.slice(1)}
          </Button>
        ))}
      </div>
      <p className="my-5 flex items-center gap-3 text-sm text-ink-3 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or use your email
      </p>
    </>
  );
}

function useForm(work: () => Promise<string | null | undefined>) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setError((await work()) ?? null);
    } catch (thrown) {
      setError(authMessage(thrown as Error));
    }
    setBusy(false);
  };
  return { error, setError, busy, onSubmit };
}

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resent, setResent] = useState(false);
  const form = useForm(async () => {
    setUnconfirmed(false);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error) {
      setUnconfirmed(error.code === "email_not_confirmed");
      return authMessage(error);
    }
    window.location.assign(next);
  });
  return (
    <>
      {form.error && <Notice tone="error">{form.error}</Notice>}
      {unconfirmed && (
        <Button
          variant="secondary"
          className="mb-5 w-full"
          disabled={resent}
          onClick={async () => {
            const { error } = await createClient().auth.resend({ type: "signup", email, options: { emailRedirectTo: callback(next) } });
            if (error) form.setError(authMessage(error));
            else setResent(true);
          }}
        >
          {resent ? "Sent. Check your inbox" : "Send the link again"}
        </Button>
      )}
      <SocialButtons next={next} onError={form.setError} />
      <form onSubmit={form.onSubmit} className="space-y-4">
        <Field label="Email">
          {(p) => <input {...p} type="email" name="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password">
          {(p) => (
            <input {...p} type="password" name="password" required autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
        </Field>
        <Button type="submit" busy={form.busy} className="w-full">
          {form.busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-4 text-[15px]">
        <Link href="/forgot-password" className="text-accent underline underline-offset-3">
          Forgot your password?
        </Link>
      </p>
    </>
  );
}

export function SignupForm({ next }: { next: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const form = useForm(async () => {
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: { data: { display_name: name.trim() }, emailRedirectTo: callback(next) },
    });
    if (error) return authMessage(error);
    // With email confirmation off, the account is ready straight away.
    if (data.session) window.location.assign(next);
    else setSent(true);
  });
  if (sent) {
    return (
      <div className="rise">
        <Notice>
          We sent a link to <strong>{email}</strong>. Open it to finish creating your account.
        </Notice>
        <p className="text-[15px] text-ink-2">
          Nothing after a few minutes? Check your spam folder. If you already have an account with this email,{" "}
          <Link href="/login" className="text-accent underline underline-offset-3">
            sign in
          </Link>{" "}
          instead.
        </p>
      </div>
    );
  }
  return (
    <>
      {form.error && <Notice tone="error">{form.error}</Notice>}
      <SocialButtons next={next} onError={form.setError} />
      <form onSubmit={form.onSubmit} className="space-y-4">
        <Field label="Name">
          {(p) => <input {...p} name="name" required maxLength={80} autoComplete="given-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Email">
          {(p) => <input {...p} type="email" name="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          {(p) => (
            <input {...p} type="password" name="password" required minLength={8} autoComplete="new-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
        </Field>
        <Button type="submit" busy={form.busy} className="w-full">
          {form.busy ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-sm text-ink-3">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-3 hover:text-ink">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-3 hover:text-ink">
            privacy page
          </Link>
          , and that you’re at least 13.
        </p>
      </form>
    </>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const form = useForm(async () => {
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: callback("/reset-password") });
    if (error) return authMessage(error);
    setSent(true);
  });
  if (sent) {
    return (
      <Notice>
        If there’s an account for <strong>{email}</strong>, a reset link is on its way. Open it in this browser.
      </Notice>
    );
  }
  return (
    <form onSubmit={form.onSubmit} className="space-y-4">
      {form.error && <Notice tone="error">{form.error}</Notice>}
      <Field label="Email">
        {(p) => <input {...p} type="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Button type="submit" busy={form.busy} className="w-full">
        {form.busy ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetForm() {
  const [password, setPassword] = useState("");
  const form = useForm(async () => {
    const auth = createClient().auth;
    const { error } = await auth.updateUser({ password });
    if (error) return authMessage(error);
    await auth.signOut({ scope: "others" });
    window.location.assign("/home");
  });
  return (
    <form onSubmit={form.onSubmit} className="space-y-4">
      {form.error && <Notice tone="error">{form.error}</Notice>}
      <Field label="New password" hint="At least 8 characters. Other devices will be signed out.">
        {(p) => (
          <input {...p} type="password" required minLength={8} autoComplete="new-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
        )}
      </Field>
      <Button type="submit" busy={form.busy} className="w-full">
        {form.busy ? "Saving…" : "Save and continue"}
      </Button>
    </form>
  );
}
