"use client";

import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await createClient().auth.signOut({ scope: "local" });
        window.location.href = "/login";
      }}
    >
      Sign out
    </Button>
  );
}
