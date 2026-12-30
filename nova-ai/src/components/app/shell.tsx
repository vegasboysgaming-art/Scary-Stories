"use client";

import clsx from "clsx";
import { Menu as MenuIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Wordmark } from "@/components/logo";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { AppProvider, goTo, router as appRouter, useApp, useAppStore, type InitialData } from "@/store/app";
import { stopSpeaking } from "@/lib/speech";
import { ChatView } from "@/components/chat/chat-view";
import { ShareDialog } from "@/components/chat/share-dialog";
import { Sidebar } from "@/components/chat/sidebar";
import { IconButton } from "@/components/ui";
import { MainNav } from "./nav";
import { SearchDialog } from "./search-dialog";
import { UpgradeDialog } from "./upgrade-dialog";

export function AppShell({ initial, children }: { initial: InitialData; children: ReactNode }) {
  return (
    <AppProvider initial={initial}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const store = useAppStore();
  const pathname = usePathname();
  const inChat = pathname === "/chat" || pathname.startsWith("/chat/");
  const [tools, setTools] = useState(false);
  const activeId = /^\/chat\/([\w-]+)/.exec(pathname)?.[1] ?? null;
  const sidebarOpen = useApp((s) => s.sidebarOpen);
  const drawerOpen = useApp((s) => s.drawerOpen);
  const announcement = useApp((s) => s.features.announcement);

  useEffect(() => store.getState().hydrate(), [store]);
  useEffect(() => {
    // Only one app runs per page, and this is how its store reaches Next's router.
    appRouter.push = (path) => router.push(path);
  }, [router]);
  // Offers installing as an app, and keeps a friendly page for when there's no connection.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") void navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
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
      <div className={clsx("shrink-0 border-r border-line max-md:hidden", inChat ? "w-16" : "w-60")}>
        <MainNav rail={inChat} />
      </div>
      {inChat && (
        <aside
          aria-label="Sidebar"
          inert={!sidebarOpen}
          className={clsx("shrink-0 overflow-hidden border-line transition-[width] duration-200 ease-out max-md:hidden", sidebarOpen ? "w-[264px] border-r" : "w-0")}
        >
          <div className="h-full w-[264px]">
            <Sidebar activeId={activeId} />
          </div>
        </aside>
      )}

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
        {inChat && !tools ? <Sidebar activeId={activeId} onTools={() => setTools(true)} /> : <MainNav />}
      </aside>

      {inChat ? (
        <ChatView conversationId={activeId} />
      ) : (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-1 border-b border-line bg-panel px-2 pt-[env(safe-area-inset-top)] md:hidden">
            <IconButton
              label="Open menu"
              className="my-1.5"
              onClick={() => {
                setTools(false);
                store.getState().set({ drawerOpen: true });
              }}
            >
              <MenuIcon size={20} />
            </IconButton>
            <Wordmark size={22} />
          </div>
          {announcement && <p className="border-b border-line bg-accent-soft px-4 py-2 text-center text-sm">{announcement}</p>}
          <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      )}
      <SearchDialog />
      <ShareDialog />
      <SettingsDialog />
      <UpgradeDialog />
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
