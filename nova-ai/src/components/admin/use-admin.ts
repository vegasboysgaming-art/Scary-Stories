"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, messageOf } from "@/lib/api";

/** Runs a change, refreshes the page's data, and keeps the outcome for display. */
export function useAdmin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const run = async (path: string, method: string, body?: unknown, success?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await api(path, { method, body });
      if (success) setNotice({ tone: "info", text: success });
      router.refresh();
      return true;
    } catch (error) {
      setNotice({ tone: "error", text: messageOf(error) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, notice, setNotice, run };
}
