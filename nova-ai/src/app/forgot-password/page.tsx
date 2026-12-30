import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, Notice } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthShell
      title="Reset your password"
      intro="Enter your email and we'll send you a link to choose a new one."
      footer={
        <Link href="/login" className="text-accent underline underline-offset-3">
          Back to sign in
        </Link>
      }
    >
      {error === "browser" && <Notice tone="error">Reset links only work in the browser that asked for them. Request a new one here, then open it in this browser.</Notice>}
      <ForgotForm />
    </AuthShell>
  );
}
