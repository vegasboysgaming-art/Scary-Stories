"use client";

import clsx from "clsx";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { AppProvider, goTo, useApp, useAppStore, type InitialData } from "@/store/app";
import { stopSpeaking } from "@/lib/speech";
import { ChatView } from "./chat-view";
import { SearchDialog } from "./search-dialog";
import { ShareDialog } from "./share-dialog";
import { Sidebar } from "./sidebar";

export function ChatApp({ initial }: { initial: InitialData }) {
  return (
    <AppProvider initial={initial}>
      <Shell />
    </AppProvider>
  );
}

function Shell() {
  const store = useAppStore();
  const pathname = usePathname();
  const activeId = /^\/chat\/([\w-]+)/.exec(pathname)?.[1] ?? null;
  const sidebarOpen = useApp((s) => s.sidebarOpen);
  const drawerOpen = useApp((s) => s.drawerOpen);

  useEffect(() => store.getState().hydrate(), [store]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("plan") !== "updated") return;
    window.history.replaceState(null, "", window.location.pathname);
    const state = store.getState();
    if (state.plan.plan === "pro") state.toast("You're on Pro. Thank you!");
    else state.set({ settings: "plan" });
  }, [store]);
  useEffect(() => stopSpeaking, [activeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const state = store.getState();
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        state.set({ searchOpen: true });
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        goTo("/chat");
      } else if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        if (state.drawerOpen) state.set({ drawerOpen: false });
        else if (activeId) state.stop(activeId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, activeId]);

  // Reports crashes that would otherwise only be visible on someone else's screen.
  useEffect(() => {
    const report = (message: string, detail?: string) => {
      if (/ResizeObserver|Script error/.test(message)) return;
      void fetch("/api/errors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.slice(0, 1000) || "Unknown error", detail: detail?.slice(0, 4000) }),
      }).catch(() => {});
    };
    const onError = (e: ErrorEvent) => report(e.message, e.error?.stack);
    const onRejection = (e: PromiseRejectionEvent) => report(String(e.reason?.message ?? e.reason), e.reason?.stack);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden">
      <aside
        aria-label="Sidebar"
        inert={!sidebarOpen}
        className={clsx(
          "shrink-0 overflow-hidden border-line transition-[width] duration-200 ease-out max-md:hidden",
          sidebarOpen ? "w-[272px] border-r" : "w-0",
        )}
      >
        <div className="h-full w-[272px]">
          <Sidebar activeId={activeId} />
        </div>
      </aside>

      <div
        aria-hidden="true"
        onClick={() => store.getState().set({ drawerOpen: false })}
        className={clsx(
          "fixed inset-0 z-30 bg-black/50 transition-opacity md:hidden",
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        aria-label="Menu"
        inert={!drawerOpen}
        className={clsx(
          "fixed inset-y-0 left-0 z-40 w-[min(300px,86vw)] shadow-float transition-transform duration-200 ease-out md:hidden",
          drawerOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <Sidebar activeId={activeId} />
      </aside>

      <ChatView conversationId={activeId} />
      <SearchDialog />
      <ShareDialog />
      <SettingsDialog />
      <Toasts />
    </div>
  );
}

function Toasts() {
  const toasts = useApp((s) => s.toasts);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[100] flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((t) => (
        <p
          key={t.id}
          className={clsx(
            "rise pointer-events-auto max-w-md rounded-xl border bg-raised px-4 py-2.5 text-[15px] shadow-float",
            t.tone === "error" ? "border-ember/60" : "border-line-strong",
          )}
        >
          {t.text}
        </p>
      ))}
    </div>
  );
}
