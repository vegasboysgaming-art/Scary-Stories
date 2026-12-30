import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, Notice } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/forms";
import { brand } from "@/config/brand";
import { safeNext } from "@/lib/safe-next";
import { getSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const next = safeNext((await searchParams).next);
  const { signups_enabled } = await getSettings();
  return (
    <AuthShell
      title={`Create your ${brand.name} account`}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-accent underline underline-offset-3">
            Sign in
          </Link>
        </>
      }
    >
      {signups_enabled ? <SignupForm next={next} /> : <Notice>Sign-ups are closed at the moment. Please check back soon.</Notice>}
    </AuthShell>
  );
}
