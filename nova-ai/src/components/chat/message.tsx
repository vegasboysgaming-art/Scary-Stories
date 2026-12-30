"use client";

import clsx from "clsx";
import {
  Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Pencil, RefreshCw, Volume2, VolumeX,
} from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { Mark } from "@/components/logo";
import { Markdown } from "@/components/markdown";
import { Button, IconButton } from "@/components/ui";
import { brand } from "@/config/brand";
import { copyText } from "@/lib/copy";
import { useSpeaker } from "@/lib/speech";
import type { Memory, Message, Source } from "@/lib/types";
import { useApp, useAppStore, type Activity } from "@/store/app";
import { AttachmentCard } from "./attachments";

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function activityText(activity: Activity | null) {
  switch (activity?.status) {
    case "searching":
      return activity.detail ? `Searching for “${activity.detail}”` : "Searching the web";
    case "reading":
      return "Reading your files";
    case "summarizing":
      return "Catching up on this long chat";
    default:
      return "Thinking";
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      label={copied ? "Copied" : "Copy"}
      className="size-8"
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }
      }}
    >
      {copied ? <Check size={16} className="text-accent" /> : <Copy size={16} />}
    </IconButton>
  );
}

function Versions({ siblings, message, onSelect }: { siblings: string[]; message: Message; onSelect: (id: string) => void }) {
  if (siblings.length < 2) return null;
  const at = siblings.indexOf(message.id);
  return (
    <span className="flex items-center text-sm text-ink-3 tabular-nums">
      <IconButton label="Previous version" className="size-7" disabled={at <= 0} onClick={() => onSelect(siblings[at - 1])}>
        <ChevronLeft size={16} />
      </IconButton>
      <span aria-label={`Version ${at + 1} of ${siblings.length}`}>
        {at + 1}/{siblings.length}
      </span>
      <IconButton label="Next version" className="size-7" disabled={at >= siblings.length - 1} onClick={() => onSelect(siblings[at + 1])}>
        <ChevronRight size={16} />
      </IconButton>
    </span>
  );
}

function MemoryCard({ memory, conversationId }: { memory: Memory; conversationId: string }) {
  const store = useAppStore();
  const [busy, setBusy] = useState(false);
  const resolve = async (approve: boolean) => {
    setBusy(true);
    await store.getState().resolveMemory(conversationId, memory, approve);
    setBusy(false);
  };
  if (memory.status === "active") {
    return (
      <button
        type="button"
        onClick={() => store.getState().set({ settings: "memory" })}
        className="mt-3 flex items-center gap-2 text-left text-sm text-ink-3 hover:text-ink"
      >
        <Bookmark size={14} className="shrink-0 fill-accent text-accent" /> Remembered: {memory.content}
      </button>
    );
  }
  return (
    <div className="rise mt-4 rounded-xl border border-line-strong bg-panel p-3.5">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Bookmark size={15} className="text-accent" /> Remember this for future chats?
      </p>
      <p className="mt-1.5">{memory.content}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" busy={busy} onClick={() => resolve(true)}>
          Remember
        </Button>
        <Button size="sm" variant="ghost" busy={busy} onClick={() => resolve(false)}>
          Don’t save
        </Button>
      </div>
    </div>
  );
}

export function Sources({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <details className="group mt-3">
      <summary className="inline-flex list-none items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-sm text-ink-2 hover:border-line-strong hover:text-ink [&::-webkit-details-marker]:hidden">
        {sources.length} {sources.length === 1 ? "source" : "sources"}
        <ChevronDown size={14} className="transition-transform group-open:rotate-180" />
      </summary>
      <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {sources.map((s) => (
          <li key={s.url}>
            <a
              href={/^https?:\/\//.test(s.url) ? s.url : undefined}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="block rounded-lg border border-line px-3 py-2 hover:border-line-strong hover:bg-panel"
            >
              <span className="block truncate text-sm font-medium">{s.title}</span>
              <span className="block truncate text-[13px] text-ink-3">{hostOf(s.url)}</span>
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}

function UserMessage(props: MessageProps) {
  const { message, siblings, busy, onEdit, onSelect } = props;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) box.current?.focus();
  }, [editing]);

  if (editing) {
    const cancel = () => {
      setDraft(message.content);
      setEditing(false);
    };
    const save = () => {
      if (!draft.trim() && !message.attachments.length) return;
      setEditing(false);
      onEdit(message, draft);
    };
    return (
      <div className="rounded-2xl border border-line-strong bg-raised p-3">
        <label className="sr-only" htmlFor={`edit-${message.id}`}>
          Edit your message
        </label>
        <textarea
          id={`edit-${message.id}`}
          ref={box}
          rows={Math.min(12, Math.max(2, draft.split("\n").length + 1))}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel();
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          }}
          className="block w-full resize-y bg-transparent text-base outline-none focus-visible:outline-none"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          <span className="mr-auto text-sm text-ink-3 max-sm:hidden">The original stays available as an earlier version.</span>
          <Button size="sm" variant="ghost" onClick={cancel}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={!draft.trim() && !message.attachments.length}>
            Send
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex flex-col items-end gap-1.5">
      {message.attachments.length > 0 && (
        <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
          {message.attachments.map((a) => (
            <AttachmentCard key={a.id} file={a} />
          ))}
        </div>
      )}
      {message.content && (
        <div className="max-w-[85%] rounded-[20px] rounded-br-md bg-bubble px-4 py-2.5 text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {message.content}
        </div>
      )}
      <div className="flex h-8 items-center gap-0.5 transition-opacity can-hover:focus-within:opacity-100 can-hover:opacity-0 can-hover:group-hover:opacity-100">
        <Versions siblings={siblings} message={message} onSelect={onSelect} />
        {message.content && <CopyButton text={message.content} />}
        <IconButton label="Edit" className="size-8" disabled={busy} onClick={() => setEditing(true)}>
          <Pencil size={15} />
        </IconButton>
      </div>
    </div>
  );
}

function AssistantMessage(props: MessageProps) {
  const { message, siblings, busy, activity, memories, conversationId, onRegenerate, onSelect, isLast } = props;
  const voice = useApp((s) => s.profile.voice_uri);
  const toast = useApp((s) => s.toast);
  const { speakingId, toggle } = useSpeaker(voice);
  const live = message.status === "streaming";
  const speaking = speakingId === message.id;
  const waiting = live && (!message.content || activity);

  return (
    <div className="group">
      {(live || message.thinking) && (
        <details className="group/think mb-2" key={live ? "live" : "done"}>
          <summary
            className={clsx(
              "inline-flex min-h-8 list-none items-center gap-2.5 text-[15px] text-ink-3 [&::-webkit-details-marker]:hidden",
              message.thinking ? "hover:text-ink" : "pointer-events-none",
            )}
          >
            <Mark size={waiting ? 24 : 18} live={live} className="transition-all" />
            <span role={live ? "status" : undefined} className={clsx("line-clamp-1", waiting && "shimmer")}>
              {waiting ? activityText(activity) : live ? "Writing" : "Thought process"}
            </span>
            {message.thinking && <ChevronDown size={15} className="shrink-0 transition-transform group-open/think:rotate-180" />}
          </summary>
          {message.thinking && (
            <div className="mt-1 mb-3 ml-2 max-h-80 overflow-y-auto border-l-2 border-line pl-4 text-[15px] leading-relaxed whitespace-pre-wrap text-ink-2">
              {message.thinking.trim()}
            </div>
          )}
        </details>
      )}
      {message.content && <Markdown text={message.content} />}

      {message.status === "stopped" && <p className="mt-2 text-sm text-ink-3">You stopped this reply.</p>}
      {message.status === "error" && (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-ember/40 bg-ember-soft px-4 py-3 text-[15px]">
          <span className="min-w-0 flex-1">{message.error ?? "The reply failed."}</span>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => onRegenerate(message)}>
            Try again
          </Button>
        </div>
      )}
      {message.status === "complete" && message.error && <p className="mt-2 text-sm text-ink-3">{message.error}</p>}

      <Sources sources={message.sources} />
      {message.memory_ids.map((id) =>
        memories[id] ? <MemoryCard key={id} memory={memories[id]} conversationId={conversationId} /> : null,
      )}

      {!live && (
        <div
          className={clsx(
            "mt-1.5 -ml-1.5 flex h-8 items-center gap-0.5 transition-opacity can-hover:focus-within:opacity-100",
            !isLast && !speaking && "can-hover:opacity-0 can-hover:group-hover:opacity-100",
          )}
        >
          <Versions siblings={siblings} message={message} onSelect={onSelect} />
          {message.content && <CopyButton text={message.content} />}
          {message.content && (
            <IconButton
              label={speaking ? "Stop reading" : "Read aloud"}
              className="size-8"
              active={speaking}
              onClick={() => {
                if (!toggle(message.id, message.content)) toast("This browser can't read text aloud.", "error");
              }}
            >
              {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </IconButton>
          )}
          <IconButton label="Regenerate" className="size-8" disabled={busy} onClick={() => onRegenerate(message)}>
            <RefreshCw size={15} />
          </IconButton>
          {message.model_name && <span className="ml-1.5 truncate text-[13px] text-ink-3">{message.model_name}</span>}
        </div>
      )}
    </div>
  );
}

interface MessageProps {
  message: Message;
  siblings: string[];
  conversationId: string;
  busy: boolean;
  isLast: boolean;
  activity: Activity | null;
  memories: Record<string, Memory>;
  onEdit: (message: Message, content: string) => void;
  onRegenerate: (message: Message) => void;
  onSelect: (id: string) => void;
}

export const MessageView = memo(
  function MessageView(props: MessageProps) {
    return (
      <article aria-label={props.message.role === "user" ? "You" : brand.assistant} className="rise">
        {props.message.role === "user" ? <UserMessage {...props} /> : <AssistantMessage {...props} />}
      </article>
    );
  },
  (a, b) =>
    a.message === b.message &&
    a.busy === b.busy &&
    a.isLast === b.isLast &&
    a.activity === b.activity &&
    a.memories === b.memories &&
    a.siblings.length === b.siblings.length &&
    a.siblings.every((id, i) => id === b.siblings[i]),
);
