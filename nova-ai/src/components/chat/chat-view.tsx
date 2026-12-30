"use client";

import { ArrowDown, Download, Menu as MenuIcon, PanelLeftOpen, Share, SquarePen } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Mark } from "@/components/logo";
import { Button, IconButton, Loading, Menu } from "@/components/ui";
import { brand } from "@/config/brand";
import { newId } from "@/lib/api";
import { pathTo, siblingsOf } from "@/lib/tree";
import type { AttachmentRef, Message } from "@/lib/types";
import { goTo, useApp, useAppStore } from "@/store/app";
import { Composer } from "./composer";
import { MessageView } from "./message";

const STARTERS = [
  { label: "Explain something", prompt: "Explain how mortgages work, step by step, as if I've never borrowed money before." },
  { label: "Draft an email", prompt: "Help me write a short, friendly email asking to move a meeting to next week. Ask me for anything you need." },
  { label: "Write some code", prompt: "Write a Python script that renames every photo in a folder by the date it was taken." },
  { label: "Plan ahead", prompt: "Plan a week of simple dinners for two people, with one shopping list. No seafood." },
];

function greeting(name: string) {
  const hour = new Date().getHours();
  const time = hour < 5 ? "Up late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const first = name.split(" ")[0];
  return first ? `${time}, ${first}` : time;
}

function Welcome() {
  const name = useApp((s) => s.profile.display_name);
  const hasModels = useApp((s) => s.models.length > 0);
  const isAdmin = useApp((s) => s.profile.role === "admin");
  // The greeting depends on the visitor's clock, so it's filled in after hydration.
  const [text, setText] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setText(greeting(name)), [name]);
  return (
    <div className="mb-7 text-center">
      <Mark size={52} className="mx-auto mb-5" />
      <h1 className="font-display min-h-[1.25em] text-[clamp(1.7rem,5vw,2.4rem)] leading-tight font-semibold tracking-tight text-balance">
        {text}
      </h1>
      {!hasModels && (
        <p className="mx-auto mt-3 max-w-md rounded-xl border border-ember/40 bg-ember-soft px-4 py-3 text-[15px]">
          {isAdmin
            ? "No AI model is ready yet. Add a provider's API key to the server's environment variables and restart, then check Admin → Models."
            : `${brand.assistant} isn't set up yet. Please check back soon.`}
        </p>
      )}
    </div>
  );
}

export function ChatView({ conversationId }: { conversationId: string | null }) {
  const store = useAppStore();
  const chat = useApp((s) => (conversationId ? s.chats[conversationId] : undefined));
  const title = useApp((s) => s.conversations.find((c) => c.id === conversationId)?.title);
  const plan = useApp((s) => s.plan);
  const sidebarOpen = useApp((s) => s.sidebarOpen);
  const announcement = useApp((s) => s.features.announcement);
  const sharing = useApp((s) => s.features.sharing);
  const [dropped, setDropped] = useState<{ files: File[]; at: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [away, setAway] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const { send, regenerate, stop, selectBranch, loadChat, set } = store.getState();

  useEffect(() => {
    if (conversationId) void loadChat(conversationId);
  }, [conversationId, loadChat]);

  useEffect(() => {
    document.title = title && conversationId ? `${title} · ${brand.name}` : brand.name;
  }, [title, conversationId]);

  const path = useMemo(() => (chat ? pathTo(chat.messages, chat.leafId) : []), [chat]);
  const streaming = Boolean(chat?.streaming);

  const toBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
    following.current = true;
  }, []);

  // Follow new text as it arrives, unless the reader has scrolled up.
  useEffect(() => {
    if (following.current) toBottom();
  }, [path, toBottom]);
  useEffect(() => toBottom(), [conversationId, chat?.state, toBottom]);

  const submit = useCallback(
    (content: string, attachments: AttachmentRef[], parentId?: string | null) => {
      const id = conversationId ?? newId();
      const parent = parentId !== undefined ? parentId : (path.at(-1)?.id ?? null);
      following.current = true;
      send({ conversationId: id, parentId: parent, content, attachments });
      if (!conversationId) goTo(`/chat/${id}`);
    },
    [conversationId, path, send],
  );
  const onEdit = useCallback((m: Message, content: string) => submit(content, m.attachments, m.parent_id), [submit]);
  const onRegenerate = useCallback(
    (m: Message) => {
      following.current = true;
      if (conversationId) regenerate(conversationId, m);
    },
    [conversationId, regenerate],
  );
  const onSelect = useCallback((id: string) => conversationId && selectBranch(conversationId, id), [conversationId, selectBranch]);

  const empty = !conversationId || (chat?.state === "ready" && !path.length);
  const spent = plan.limit !== null && plan.used >= plan.limit;
  const composer = (
    <>
    {spent && (
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent bg-accent-soft px-4 py-2.5 text-left text-[15px]">
        <span>You’ve used your {plan.plan_name} credits for this month.</span>
        <Button size="sm" onClick={() => goTo("/plans")}>
          See plans
        </Button>
      </div>
    )}
    <Composer
      key={conversationId ?? "new"}
      conversationId={conversationId}
      streaming={streaming}
      dropped={dropped}
      onSend={submit}
      onStop={() => conversationId && stop(conversationId)}
    />
    </>
  );

  return (
    <main
      className="relative flex h-full min-w-0 flex-1 flex-col"
      onDragEnter={(e) => e.dataTransfer.types.includes("Files") && setDragging(true)}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const files = [...e.dataTransfer.files];
        if (files.length) setDropped({ files, at: Date.now() });
      }}
    >
      <header className="flex h-14 shrink-0 items-center gap-1 px-2 pt-[env(safe-area-inset-top)] sm:px-3" style={{ height: "calc(56px + env(safe-area-inset-top))" }}>
        <IconButton label="Open menu" className="md:hidden" onClick={() => set({ drawerOpen: true })}>
          <MenuIcon size={20} />
        </IconButton>
        {!sidebarOpen && (
          <IconButton label="Open sidebar" className="max-md:hidden" onClick={() => set({ sidebarOpen: true })}>
            <PanelLeftOpen size={18} />
          </IconButton>
        )}
        <p className="min-w-0 flex-1 truncate px-2 text-[15px] font-medium">{conversationId ? title : ""}</p>
        {conversationId && path.length > 0 && !streaming && (
          <Menu
            label="Export chat"
            align="end"
            trigger={(p) => (
              <IconButton {...p} label="Export chat">
                <Download size={18} />
              </IconButton>
            )}
            items={[
              { label: "As a document", detail: "Markdown", onSelect: () => window.location.assign(`/api/conversations/${conversationId}/export?format=md`) },
              { label: "As data", detail: "JSON", onSelect: () => window.location.assign(`/api/conversations/${conversationId}/export?format=json`) },
            ]}
          />
        )}
        {conversationId && path.length > 0 && !streaming && sharing && (
          <IconButton label="Share chat" onClick={() => set({ shareId: conversationId })}>
            <Share size={18} />
          </IconButton>
        )}
        {conversationId && (
          <IconButton label="New chat" className={sidebarOpen ? "md:hidden" : ""} onClick={() => goTo("/chat")}>
            <SquarePen size={18} />
          </IconButton>
        )}
      </header>
      {announcement && <p className="border-y border-line bg-accent-soft px-4 py-2 text-center text-sm">{announcement}</p>}

      {empty ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="mx-auto my-auto w-full max-w-[46rem] py-6 sm:pb-[14vh]">
            <Welcome />
            {composer}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("suggest-draft", { detail: s.prompt }))}
                  className="h-9 rounded-lg border border-line px-3 text-[15px] text-ink-2 hover:border-line-strong hover:bg-panel hover:text-ink"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget;
              const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
              following.current = distance < 80;
              setAway(distance > 240);
            }}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6"
          >
            {(!chat || chat.state === "loading") && <Loading label="Opening chat" />}
            {chat?.state === "missing" && (
              <div className="grid h-full place-items-center text-center">
                <div>
                  <h1 className="font-display text-xl font-semibold">This chat isn’t here</h1>
                  <p className="mt-1.5 text-ink-2">It may have been deleted, or it belongs to another account.</p>
                  <Button className="mt-5" onClick={() => goTo("/chat")}>
                    Start a new chat
                  </Button>
                </div>
              </div>
            )}
            {chat?.state === "failed" && (
              <div className="grid h-full place-items-center text-center">
                <div>
                  <h1 className="font-display text-xl font-semibold">This chat didn’t load</h1>
                  <p className="mt-1.5 text-ink-2">Check your connection, then try again.</p>
                  <Button className="mt-5" onClick={() => loadChat(conversationId!, true)}>
                    Try again
                  </Button>
                </div>
              </div>
            )}
            {path.length > 0 && (
              <div className="mx-auto w-full max-w-[46rem] space-y-7 pt-4 pb-10">
                {path.map((m, i) => (
                  <MessageView
                    key={m.id}
                    message={m}
                    siblings={siblingsOf(chat!.messages, m).map((s) => s.id)}
                    conversationId={conversationId!}
                    busy={streaming}
                    isLast={i === path.length - 1}
                    activity={chat!.streaming === m.id ? chat!.activity : null}
                    memories={chat!.memories}
                    onEdit={onEdit}
                    onRegenerate={onRegenerate}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            )}
          </div>
          {chat?.state === "ready" && (
            <div className="relative shrink-0 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] sm:px-6">
              {away && (
                <button
                  type="button"
                  aria-label="Scroll to the latest message"
                  onClick={() => toBottom(true)}
                  className="fade absolute -top-12 left-1/2 grid size-9 -translate-x-1/2 place-items-center rounded-full border border-line-strong bg-raised shadow-float hover:bg-panel"
                >
                  <ArrowDown size={17} />
                </button>
              )}
              <div className="mx-auto w-full max-w-[46rem]">
                {composer}
                <p className="pt-2 text-center text-[13px] text-ink-3">{brand.assistant} can make mistakes. Check anything important.</p>
              </div>
            </div>
          )}
        </>
      )}
      {dragging && (
        <div className="fade pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-bg/90 text-lg font-medium">
          Drop files to attach them
        </div>
      )}
    </main>
  );
}
