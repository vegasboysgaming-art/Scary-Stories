import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";

export default function SuspendedPage() {
  return (
    <AuthShell title="This account is suspended" intro="You can't use it at the moment. If you think that's a mistake, contact the site's administrator.">
      <SignOutButton />
    </AuthShell>
  );
}
