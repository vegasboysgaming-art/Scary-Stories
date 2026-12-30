"use client";

import clsx from "clsx";
import {
  Ellipsis, LogOut, PanelLeftClose, Pencil, Pin, PinOff, Search, Settings, Share, Shield, SquarePen, Trash2,
} from "lucide-react";
import Link from "next/link";
import { memo, useMemo, useState } from "react";
import { Wordmark } from "@/components/logo";
import { ConfirmDialog, IconButton, Menu } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Conversation } from "@/lib/types";
import { goTo, useApp, useAppStore } from "@/store/app";

function groupByDate(conversations: Conversation[]) {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const daysAgo = (n: number) => midnight.getTime() - n * 86_400_000;
  const groups: [string, Conversation[]][] = [
    ["Pinned", []], ["Today", []], ["Yesterday", []], ["Last 7 days", []], ["Last 30 days", []], ["Older", []],
  ];
  for (const c of [...conversations].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))) {
    const at = Date.parse(c.updated_at);
    const index = c.pinned ? 0 : at >= daysAgo(0) ? 1 : at >= daysAgo(1) ? 2 : at >= daysAgo(7) ? 3 : at >= daysAgo(30) ? 4 : 5;
    groups[index][1].push(c);
  }
  return groups.filter(([, list]) => list.length);
}

/** Real links, so they can be opened in a new tab, but a plain click switches instantly. */
export function useOpenChat() {
  const store = useAppStore();
  return (e: React.MouseEvent, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    goTo(path);
    store.getState().set({ drawerOpen: false });
  };
}

const Row = memo(function Row({ conversation, active, busy }: { conversation: Conversation; active: boolean; busy: boolean }) {
  const store = useAppStore();
  const sharing = useApp((s) => s.features.sharing);
  const open = useOpenChat();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { id, title, pinned } = conversation;

  if (editing) {
    const save = (value: string) => {
      setEditing(false);
      const next = value.trim();
      if (next && next !== title) void store.getState().renameChat(id, next);
    };
    return (
      <input
        autoFocus
        aria-label="Chat name"
        defaultValue={title}
        maxLength={200}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => save(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = title;
            e.currentTarget.blur();
          }
        }}
        className="field h-9 py-1"
      />
    );
  }
  return (
    <div className={clsx("group relative flex items-center rounded-lg", active ? "bg-ink/9" : "hover:bg-ink/5")}>
      <a
        href={`/chat/${id}`}
        onClick={(e) => open(e, `/chat/${id}`)}
        aria-current={active ? "page" : undefined}
        title={title}
        className="flex h-9 min-w-0 flex-1 items-center gap-2 pr-9 pl-2.5 text-[15px]"
      >
        <span className="truncate">{title}</span>
        {busy && <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-accent" aria-label="Replying" />}
      </a>
      <Menu
        label={`Options for ${title}`}
        align="end"
        width={190}
        trigger={(p) => (
          <button
            {...p}
            type="button"
            aria-label={`Options for ${title}`}
            className={clsx(
              "absolute right-1 grid size-7 place-items-center rounded-md text-ink-2 hover:bg-ink/10 hover:text-ink",
              !active && !p["aria-expanded"] && "can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:focus-visible:opacity-100",
            )}
          >
            <Ellipsis size={16} />
          </button>
        )}
        items={[
          { label: pinned ? "Unpin" : "Pin", icon: pinned ? <PinOff size={16} /> : <Pin size={16} />, onSelect: () => void store.getState().pinChat(id, !pinned) },
          { label: "Rename", icon: <Pencil size={16} />, onSelect: () => setEditing(true) },
          ...(sharing ? [{ label: "Share", icon: <Share size={16} />, onSelect: () => store.getState().set({ shareId: id }) }] : []),
          { label: "Delete", icon: <Trash2 size={16} />, danger: true, onSelect: () => setConfirming(true) },
        ]}
      />
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Delete this chat?"
        body={
          <p>
            “{title}” and any files in it will be deleted for good. If you shared it, the link will stop working.
          </p>
        }
        action="Delete chat"
        onConfirm={() => store.getState().deleteChat(id)}
      />
    </div>
  );
});

export function Sidebar({ activeId }: { activeId: string | null }) {
  const store = useAppStore();
  const conversations = useApp((s) => s.conversations);
  const chats = useApp((s) => s.chats);
  const more = useApp((s) => s.more);
  const profile = useApp((s) => s.profile);
  // "Today" depends on the visitor's time zone, which the server doesn't know.
  const hydrated = useApp((s) => s.hydrated);
  const groups = useMemo(() => (hydrated ? groupByDate(conversations) : []), [hydrated, conversations]);
  const [loadingMore, setLoadingMore] = useState(false);
  const open = useOpenChat();
  const set = store.getState().set;
  const name = profile.display_name || profile.email.split("@")[0];

  return (
    <div className="flex h-full w-full flex-col bg-panel pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-14 items-center justify-between pr-2 pl-3.5">
        <a href="/chat" onClick={(e) => open(e, "/chat")} className="rounded-lg">
          <Wordmark />
        </a>
        <IconButton label="Close sidebar" onClick={() => set({ sidebarOpen: false, drawerOpen: false })}>
          <PanelLeftClose size={18} />
        </IconButton>
      </div>
      <div className="space-y-0.5 px-2 pb-2">
        <a
          href="/chat"
          onClick={(e) => open(e, "/chat")}
          className="flex h-10 items-center gap-2.5 rounded-lg border border-line-strong bg-raised px-2.5 font-medium hover:border-accent"
        >
          <SquarePen size={17} className="text-accent" /> New chat
        </a>
        <button
          type="button"
          onClick={() => set({ searchOpen: true, drawerOpen: false })}
          className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-ink-2 hover:bg-ink/5 hover:text-ink"
        >
          <Search size={17} /> Search chats
          <kbd className="ml-auto font-sans text-xs text-ink-3 max-md:hidden">Ctrl K</kbd>
        </button>
      </div>
      <nav aria-label="Chats" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!conversations.length && <p className="px-2.5 pt-4 text-sm text-ink-3">Your chats will be saved here.</p>}
        {groups.map(([label, list]) => (
          <section key={label} aria-label={label} className="pt-3">
            <h2 className="px-2.5 pb-1 text-[13px] text-ink-3">{label}</h2>
            {list.map((c) => (
              <Row key={c.id} conversation={c} active={c.id === activeId} busy={Boolean(chats[c.id]?.streaming)} />
            ))}
          </section>
        ))}
        {more && (
          <button
            type="button"
            disabled={loadingMore}
            onClick={async () => {
              setLoadingMore(true);
              await store.getState().loadMore();
              setLoadingMore(false);
            }}
            className="mt-2 h-9 w-full rounded-lg text-sm text-ink-2 hover:bg-ink/5"
          >
            {loadingMore ? "Loading…" : "Show older chats"}
          </button>
        )}
      </nav>
      <div className="border-t border-line p-2">
        <Menu
          label="Account"
          width={240}
          trigger={(p) => (
            <button {...p} type="button" className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-ink/5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent uppercase">
                {name[0]}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] leading-tight font-medium">{name}</span>
                <span className="block truncate text-[13px] text-ink-3">{profile.email}</span>
              </span>
            </button>
          )}
          items={[
            { label: "Settings", icon: <Settings size={16} />, onSelect: () => set({ settings: "general", drawerOpen: false }) },
            {
              label: "Sign out",
              icon: <LogOut size={16} />,
              onSelect: async () => {
                await createClient().auth.signOut({ scope: "local" });
                window.location.href = "/login";
              },
            },
          ]}
        />
        {profile.role === "admin" && (
          <Link href="/admin" prefetch={false} className="mt-0.5 flex h-9 items-center gap-2.5 rounded-lg px-3 text-[15px] text-ink-2 hover:bg-ink/5 hover:text-ink">
            <Shield size={16} /> Admin dashboard
          </Link>
        )}
      </div>
    </div>
  );
}
