"use client";

import { useEffect } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    void fetch("/api/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: (error.message || "Page crashed").slice(0, 1000), detail: error.stack?.slice(0, 4000) ?? error.digest }),
    }).catch(() => {});
  }, [error]);
  return (
    <AuthShell title="This page hit a problem" intro="Your chats are safe. Trying again usually fixes it.">
      <Button onClick={() => retry()}>Try again</Button>
    </AuthShell>
  );
}
