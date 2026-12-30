import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/forms";
import { getSession } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage() {
  const session = await getSession();
  if (!session) redirect("/forgot-password");
  return (
    <AuthShell title="Choose a new password" intro={session.user.email}>
      <ResetForm />
    </AuthShell>
  );
}
