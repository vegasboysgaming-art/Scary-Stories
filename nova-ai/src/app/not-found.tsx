import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { buttonClass } from "@/lib/button-class";

export default function NotFound() {
  return (
    <AuthShell title="There's nothing here" intro="The page may have moved, or the link may no longer work.">
      <Link href="/home" className={buttonClass()}>
        Go home
      </Link>
    </AuthShell>
  );
}
