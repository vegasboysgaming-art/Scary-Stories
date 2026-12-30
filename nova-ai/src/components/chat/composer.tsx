"use client";

import clsx from "clsx";
import { ArrowUp, Globe, Mic, Paperclip, Square } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui";
import { brand } from "@/config/brand";
import { api, messageOf, newId } from "@/lib/api";
import { useDictation } from "@/lib/speech";
import type { AttachmentRef } from "@/lib/types";
import { uploadFile } from "@/lib/upload";
import { useApp, useAppStore } from "@/store/app";
import { AttachmentCard } from "./attachments";
import { EffortMenu, ModelMenu, useModel } from "./model-menu";

const MAX_FILES = 10;
export const DRAFT_KEY = "landing-draft";

interface PendingFile {
  key: string;
  name: string;
  size: number;
  isImage: boolean;
  preview?: string;
  ref?: AttachmentRef;
}

// Unsent text survives switching between chats.
const drafts = new Map<string, { text: string; files: PendingFile[] }>();

export function Composer({
  conversationId,
  streaming,
  onSend,
  onStop,
  dropped,
}: {
  conversationId: string | null;
  streaming: boolean;
  onSend: (text: string, attachments: AttachmentRef[]) => void;
  onStop: () => void;
  /** Files dropped anywhere on the page. */
  dropped: { files: File[]; at: number } | null;
}) {
  const store = useAppStore();
  const features = useApp((s) => s.features);
  const webSearch = useApp((s) => s.webSearch);
  const userId = useApp((s) => s.profile.id);
  const model = useModel();
  const key = conversationId ?? "new";
  const [text, setText] = useState(() => drafts.get(key)?.text ?? "");
  const [files, setFiles] = useState<PendingFile[]>(() => drafts.get(key)?.files ?? []);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const beforeDictation = useRef("");
  const toast = store.getState().toast;

  useEffect(() => {
    drafts.set(key, { text, files });
  }, [key, text, files]);

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, innerHeight * 0.4)}px`;
  }, [text]);

  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) input.current?.focus();
    if (!conversationId) {
      const draft = sessionStorage.getItem(DRAFT_KEY);
      if (draft) {
        sessionStorage.removeItem(DRAFT_KEY);
        // Picks up what someone typed on the landing page before signing up.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setText(draft);
      }
    }
  }, [conversationId]);

  const addFiles = useCallback(
    (list: File[]) => {
      if (!features.uploads) return toast("File uploads are turned off.", "error");
      const room = MAX_FILES - files.length;
      if (list.length > room) toast(`You can attach up to ${MAX_FILES} files to a message.`, "error");
      for (const file of list.slice(0, Math.max(0, room))) {
        const isImage = file.type.startsWith("image/") && file.type !== "image/svg+xml";
        const item: PendingFile = {
          key: newId(),
          name: file.name || "Pasted image",
          size: file.size,
          isImage,
          preview: isImage ? URL.createObjectURL(file) : undefined,
        };
        setFiles((f) => [...f, item]);
        uploadFile(file, userId).then(
          (ref) => setFiles((f) => f.map((x) => (x.key === item.key ? { ...x, ref } : x))),
          (error) => {
            toast(messageOf(error), "error");
            setFiles((f) => f.filter((x) => x.key !== item.key));
          },
        );
      }
    },
    [features.uploads, files.length, toast, userId],
  );

  const handled = useRef(0);
  useEffect(() => {
    if (!dropped || dropped.at === handled.current) return;
    handled.current = dropped.at;
    // Files arrive from a drop on the surrounding page, outside this component.
    addFiles(dropped.files);
  }, [dropped, addFiles]);

  useEffect(() => {
    const restore = (e: Event) => {
      const d = (e as CustomEvent<{ conversationId: string | null; content: string; attachments: AttachmentRef[] }>).detail;
      if (d.conversationId !== conversationId) return;
      setText((t) => t || d.content);
      setFiles((f) =>
        f.length ? f : d.attachments.map((a) => ({ key: a.id, name: a.name, size: a.size, isImage: a.kind === "image", ref: a })),
      );
    };
    window.addEventListener("restore-draft", restore);
    return () => window.removeEventListener("restore-draft", restore);
  }, [conversationId]);

  useEffect(() => {
    const suggest = (e: Event) => {
      setText((e as CustomEvent<string>).detail);
      input.current?.focus();
    };
    window.addEventListener("suggest-draft", suggest);
    return () => window.removeEventListener("suggest-draft", suggest);
  }, []);

  const dictation = useDictation({
    serverFallback: features.transcription,
    onText: (heard) => setText([beforeDictation.current, heard].filter(Boolean).join(" ")),
    onError: (message) => toast(message, "error"),
  });

  const uploading = files.some((f) => !f.ref);
  const canSend = Boolean(text.trim() || files.length) && !uploading && !streaming && Boolean(model);

  const submit = () => {
    if (!canSend) return;
    if (dictation.state === "listening") dictation.stop();
    onSend(text, files.map((f) => f.ref!));
    drafts.delete(key);
    setText("");
    setFiles([]);
  };

  const canSearch = features.webSearch && model?.webSearch;
  const imagesUnseen = files.some((f) => f.isImage) && model && !model.vision;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="rounded-2xl border border-line-strong bg-raised shadow-float transition-colors focus-within:border-accent"
    >
      {files.length > 0 && (
        <div className="flex flex-wrap gap-3 px-3.5 pt-3.5">
          {files.map((f) => (
            <AttachmentCard
              key={f.key}
              file={f.ref ?? { name: f.name, kind: f.isImage ? "image" : "text", size: f.size }}
              preview={f.preview}
              uploading={!f.ref}
              onRemove={() => {
                setFiles((list) => list.filter((x) => x.key !== f.key));
                if (f.ref) api(`/api/files/${f.ref.id}`, { method: "DELETE" }).catch(() => {});
              }}
            />
          ))}
        </div>
      )}
      {imagesUnseen && <p className="px-4 pt-2 text-sm text-ember">{model.name} can’t view images. Pick another model to use them.</p>}
      <label className="sr-only" htmlFor="message-box">
        Message {brand.assistant}
      </label>
      <textarea
        id="message-box"
        ref={input}
        rows={1}
        value={text}
        placeholder={dictation.state === "listening" ? "Listening…" : `Message ${brand.assistant}`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // On touch keyboards Return makes a new line; the button sends.
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) {
            e.preventDefault();
            submit();
          }
        }}
        onPaste={(e) => {
          const pasted = [...e.clipboardData.files];
          if (pasted.length) {
            e.preventDefault();
            addFiles(pasted);
          }
        }}
        className="block max-h-[40dvh] w-full resize-none bg-transparent px-4 pt-3.5 pb-1.5 text-base leading-normal outline-none placeholder:text-ink-3 focus-visible:outline-none"
      />
      <div className="flex items-center gap-0.5 px-2 pb-2">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          aria-label="Attach files"
          accept="image/*,.pdf,.docx,.txt,.md,.csv,.tsv,.json,.xml,.yaml,.yml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.h,.cs,.go,.rs,.rb,.php,.swift,.kt,.sql,.sh,.log,.toml,.ini,text/*"
          onChange={(e) => {
            addFiles([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        {features.uploads && (
          <IconButton label="Attach files" onClick={() => picker.current?.click()}>
            <Paperclip size={18} />
          </IconButton>
        )}
        {canSearch && (
          <IconButton
            label={webSearch ? "Web search is on" : "Web search is off"}
            aria-pressed={webSearch}
            active={webSearch}
            onClick={() => store.getState().set({ webSearch: !webSearch })}
          >
            <Globe size={18} />
          </IconButton>
        )}
        <ModelMenu />
        <span className="flex-1" />
        <EffortMenu />
        {dictation.supported && (
          <IconButton
            label={dictation.state === "listening" ? "Stop listening" : "Speak your message"}
            aria-pressed={dictation.state === "listening"}
            disabled={dictation.state === "transcribing"}
            onClick={() => {
              if (dictation.state === "listening") return dictation.stop();
              beforeDictation.current = text.trim();
              void dictation.start();
            }}
            className={clsx(dictation.state === "listening" && "animate-pulse bg-ember-soft text-ember")}
          >
            <Mic size={18} />
          </IconButton>
        )}
        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop generating"
            title="Stop generating"
            className="ml-1 grid size-9 shrink-0 place-items-center rounded-[10px] bg-ink text-bg hover:opacity-85"
          >
            <Square size={13} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            title="Send message"
            className="ml-1 grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent transition hover:brightness-110 disabled:bg-ink/10 disabled:text-ink-3"
          >
            <ArrowUp size={19} />
          </button>
        )}
      </div>
    </form>
  );
}
