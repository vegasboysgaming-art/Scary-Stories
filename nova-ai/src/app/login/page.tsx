import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, Notice } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/forms";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  expired: "That link has expired or was already used. Sign in, and we'll send a new one if you need it.",
  link: "That link didn't work. Try signing in.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  return (
    <AuthShell
      title="Welcome back"
      footer={
        <>
          New here?{" "}
          <Link href={`/signup${params.next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-accent underline underline-offset-3">
            Create an account
          </Link>
        </>
      }
    >
      {params.notice === "confirmed" && <Notice>Your email is confirmed. Sign in to get started.</Notice>}
      {params.error && ERRORS[params.error] && <Notice tone="error">{ERRORS[params.error]}</Notice>}
      <LoginForm next={next} />
    </AuthShell>
  );
}
