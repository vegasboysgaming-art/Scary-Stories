"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import { api, ApiFailure, messageOf, newId } from "@/lib/api";
import type { Theme } from "@/lib/theme";
import { latestLeaf } from "@/lib/tree";
import type {
  AttachmentRef,
  Conversation,
  Effort,
  Features,
  MediaModelOption,
  Memory,
  Message,
  ModelOption,
  Offer,
  PlanStatus,
  Profile,
  StreamEvent,
} from "@/lib/types";

export interface Activity {
  status: "thinking" | "searching" | "reading" | "summarizing";
  detail?: string;
}

export interface ChatState {
  state: "loading" | "ready" | "missing" | "failed";
  messages: Message[];
  leafId: string | null;
  /** Id of the reply being generated, if any. */
  streaming: string | null;
  activity: Activity | null;
  /** Memories proposed in this chat. Missing from the map means the user dismissed or deleted it. */
  memories: Record<string, Memory>;
}

export interface Toast {
  id: string;
  text: string;
  tone: "info" | "error";
}

export type SettingsTab = "general" | "personal" | "memory" | "shared" | "plan" | "account";

export interface InitialData {
  profile: Profile;
  plan: PlanStatus;
  models: ModelOption[];
  /** Every image, video, voice and music model that is switched on, ready or not. */
  mediaModels: MediaModelOption[];
  offers: Offer[];
  defaultModelId: string | null;
  features: Features;
  conversations: Conversation[];
  more: boolean;
  theme: Theme;
}

/** What the upgrade screen is about: something a higher plan has, or running out of credits. */
export interface Upgrade {
  what: string;
  gain: string;
  rank: number;
  credits?: boolean;
}

interface AppState extends InitialData {
  chats: Record<string, ChatState>;
  modelId: string | null;
  effort: Effort;
  webSearch: boolean;
  sidebarOpen: boolean;
  /** False until the page is running in the browser, where its clock and saved choices are known. */
  hydrated: boolean;
  drawerOpen: boolean;
  searchOpen: boolean;
  settings: SettingsTab | null;
  shareId: string | null;
  upgrade: Upgrade | null;
  toasts: Toast[];

  set: (patch: Partial<AppState>) => void;
  hydrate: () => void;
  toast: (text: string, tone?: Toast["tone"]) => void;
  /** Shows what went wrong: the upgrade screen for things a plan doesn't cover, otherwise a message. */
  fail: (error: unknown) => void;
  refreshPlan: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  loadChat: (id: string, force?: boolean) => Promise<void>;
  loadMore: () => Promise<void>;
  send: (options: {
    conversationId: string;
    parentId: string | null;
    content: string;
    attachments: AttachmentRef[];
  }) => void;
  regenerate: (conversationId: string, assistant: Message) => void;
  stop: (conversationId: string) => void;
  selectBranch: (conversationId: string, messageId: string) => void;
  renameChat: (id: string, title: string) => Promise<void>;
  pinChat: (id: string, pinned: boolean) => Promise<void>;
  deleteChat: (id: string) => Promise<void>;
  resolveMemory: (conversationId: string, memory: Memory, approve: boolean) => Promise<void>;
}

const emptyChat = (): ChatState => ({
  state: "ready",
  messages: [],
  leafId: null,
  streaming: null,
  activity: null,
  memories: {},
});

function remembered<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = localStorage.getItem(key) as T | null;
  return value && allowed.includes(value) ? value : fallback;
}

/** Set by the app shell. Moving between chats is instant; moving to another page goes through the router. */
export const router: { push: (path: string) => void } = { push: (path) => window.location.assign(path) };
export function goTo(path: string, replace = false) {
  if (window.location.pathname === path) return;
  const chat = (p: string) => p === "/chat" || p.startsWith("/chat/");
  if (!chat(path) || !chat(window.location.pathname)) return router.push(path);
  window.history[replace ? "replaceState" : "pushState"](null, "", path);
}

function createAppStore(initial: InitialData) {
  const controllers = new Map<string, AbortController>();

  return createStore<AppState>()((set, get) => {
    const patchChat = (id: string, patch: Partial<ChatState> | ((c: ChatState) => Partial<ChatState>)) =>
      set((s) => {
        const chat = s.chats[id];
        if (!chat) return s;
        return { chats: { ...s.chats, [id]: { ...chat, ...(typeof patch === "function" ? patch(chat) : patch) } } };
      });
    const patchMessage = (chatId: string, messageId: string, patch: (m: Message) => Partial<Message>) =>
      patchChat(chatId, (c) => ({
        messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...patch(m) } : m)),
      }));
    const patchConversation = (id: string, patch: Partial<Conversation>) =>
      set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));

    /** Sends the request, then applies the event stream to the reply as it arrives. */
    async function run(conversationId: string, assistant: Message, body: Record<string, unknown>, onRejected: () => void) {
      const controller = new AbortController();
      controllers.set(conversationId, controller);
      const { modelId, effort, webSearch } = get();

      // Text is revealed at a steady pace instead of in the uneven bursts the network delivers.
      let pending = "";
      const reveal = (all = false) => {
        if (!pending) return;
        const count = all ? pending.length : Math.max(2, Math.ceil(pending.length / 7));
        const piece = pending.slice(0, count);
        pending = pending.slice(count);
        patchMessage(conversationId, assistant.id, (m) => ({ content: m.content + piece }));
      };
      const timer = setInterval(reveal, 33);

      let started = false;
      let finished = false;
      const apply = (event: StreamEvent) => {
        switch (event.type) {
          case "start":
            patchMessage(conversationId, assistant.id, () => ({ model_name: event.model }));
            break;
          case "text":
            pending += event.text;
            patchChat(conversationId, (c) => (c.activity ? { activity: null } : {}));
            break;
          case "thinking":
            patchMessage(conversationId, assistant.id, (m) => ({ thinking: m.thinking + event.text }));
            break;
          case "status":
            patchChat(conversationId, { activity: { status: event.status, detail: event.detail } });
            break;
          case "sources":
            patchMessage(conversationId, assistant.id, () => ({ sources: event.sources }));
            break;
          case "memory":
            patchChat(conversationId, (c) => ({ memories: { ...c.memories, [event.memory.id]: event.memory } }));
            patchMessage(conversationId, assistant.id, (m) => ({ memory_ids: [...m.memory_ids, event.memory.id] }));
            break;
          case "title":
            patchConversation(conversationId, { title: event.title });
            break;
          case "error":
            reveal(true);
            patchMessage(conversationId, assistant.id, () => ({ status: "error", error: event.message }));
            break;
          case "done":
            finished = true;
            if (event.plan) set({ plan: event.plan });
            reveal(true);
            patchMessage(conversationId, assistant.id, (m) => ({ status: event.status, error: m.error ?? event.note ?? null }));
            break;
        }
      };

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId, assistantId: assistant.id, modelId, effort, webSearch, ...body }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const data = await response.json().catch(() => null);
          throw new ApiFailure(data?.error ?? "Something went wrong. Please try again.", response.status, data?.code, data?.detail);
        }
        started = true;
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop()!;
          for (const line of lines) if (line) apply(JSON.parse(line) as StreamEvent);
        }
        if (!finished) throw new Error("The connection dropped before the reply was finished.");
      } catch (error) {
        reveal(true);
        if (controller.signal.aborted) {
          patchMessage(conversationId, assistant.id, () => ({ status: "stopped" }));
        } else if (!started) {
          // Nothing was saved, so put things back the way they were.
          onRejected();
          if (error instanceof TypeError) get().toast("You seem to be offline. Your message is back in the box.", "error");
          else get().fail(error);
        } else {
          patchMessage(conversationId, assistant.id, () => ({ status: "error", error: messageOf(error) }));
        }
      } finally {
        clearInterval(timer);
        if (controllers.get(conversationId) === controller) {
          controllers.delete(conversationId);
          patchChat(conversationId, { streaming: null, activity: null });
        }
      }
    }

    const blankReply = (parentId: string): Message => ({
      id: newId(),
      parent_id: parentId,
      role: "assistant",
      content: "",
      thinking: "",
      attachments: [],
      sources: [],
      memory_ids: [],
      model_name: null,
      status: "streaming",
      error: null,
      created_at: new Date(Date.now() + 1).toISOString(),
    });

    return {
      ...initial,
      chats: {},
      modelId: initial.defaultModelId,
      effort: "medium",
      webSearch: true,
      sidebarOpen: true,
      hydrated: false,
      drawerOpen: false,
      searchOpen: false,
      settings: null,
      shareId: null,
      upgrade: null,
      toasts: [],

      set: (patch) => {
        set(patch);
        if (patch.effort) localStorage.setItem("effort", patch.effort);
        if (patch.webSearch !== undefined) localStorage.setItem("web-search", patch.webSearch ? "on" : "off");
        if (patch.sidebarOpen !== undefined) localStorage.setItem("sidebar", patch.sidebarOpen ? "open" : "closed");
      },

      hydrate: () =>
        set({
          hydrated: true,
          effort: remembered<Effort>("effort", ["low", "medium", "high"], "medium"),
          webSearch: remembered("web-search", ["on", "off"], "on") === "on",
          sidebarOpen: remembered("sidebar", ["open", "closed"], "open") === "open",
        }),

      toast: (text, tone = "info") => {
        const id = newId();
        set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
        setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === "error" ? 7000 : 3500);
      },

      fail: (error) => {
        const { code, detail } = error instanceof ApiFailure ? error : { code: undefined, detail: undefined };
        if (code === "upgrade" && detail) set({ upgrade: { what: detail.what ?? "This", gain: detail.gain ?? "", rank: detail.rank ?? 1 } });
        else if (code === "credits") set({ upgrade: { what: messageOf(error), gain: "", rank: Math.min(3, get().plan.rank + 1), credits: true } });
        else get().toast(messageOf(error), "error");
      },
      refreshPlan: async () => {
        await api<{ plan: PlanStatus }>("/api/plan").then(({ plan }) => set({ plan }), () => {});
      },

      updateProfile: async (patch) => {
        const before = get().profile;
        set({ profile: { ...before, ...patch } });
        try {
          await api("/api/profile", { method: "PATCH", body: patch });
        } catch (error) {
          set({ profile: before });
          get().toast(messageOf(error), "error");
          throw error;
        }
      },

      loadChat: async (id, force = false) => {
        const existing = get().chats[id];
        if (existing && !force && existing.state !== "failed") return;
        set((s) => ({ chats: { ...s.chats, [id]: { ...emptyChat(), state: "loading" } } }));
        try {
          const data = await api<{
            conversation: Conversation & { current_leaf_id: string | null; model_id: string | null };
            messages: Message[];
            memories: Memory[];
          }>(`/api/conversations/${id}`);
          const messages = data.messages.map((m) =>
            // No stream is attached to this page, so whatever was being written has ended.
            m.status === "streaming" ? { ...m, status: "stopped" as const } : m,
          );
          patchChat(id, {
            state: "ready",
            messages,
            leafId: messages.some((m) => m.id === data.conversation.current_leaf_id)
              ? data.conversation.current_leaf_id
              : latestLeaf(messages, null),
            memories: Object.fromEntries(data.memories.map((m) => [m.id, m])),
          });
          if (!get().conversations.some((c) => c.id === id)) {
            const { title, pinned, updated_at } = data.conversation;
            set((s) => ({ conversations: [...s.conversations, { id, title, pinned, updated_at }] }));
          }
        } catch (error) {
          const text = messageOf(error);
          patchChat(id, { state: /doesn't exist/.test(text) ? "missing" : "failed" });
        }
      },

      loadMore: async () => {
        const oldest = get()
          .conversations.filter((c) => !c.pinned)
          .reduce<string | null>((min, c) => (!min || c.updated_at < min ? c.updated_at : min), null);
        if (!oldest) return;
        try {
          const page = await api<{ conversations: Conversation[]; more: boolean }>(
            `/api/conversations?before=${encodeURIComponent(oldest)}`,
          );
          set((s) => {
            const known = new Set(s.conversations.map((c) => c.id));
            return { conversations: [...s.conversations, ...page.conversations.filter((c) => !known.has(c.id))], more: page.more };
          });
        } catch (error) {
          get().toast(messageOf(error), "error");
        }
      },

      send: ({ conversationId, parentId, content, attachments }) => {
        if (controllers.has(conversationId)) return;
        const before = get().chats[conversationId];
        const isNew = !get().conversations.some((c) => c.id === conversationId);
        const message: Message = {
          id: newId(),
          parent_id: parentId,
          role: "user",
          content: content.trim(),
          thinking: "",
          attachments,
          sources: [],
          memory_ids: [],
          model_name: null,
          status: "complete",
          error: null,
          created_at: new Date().toISOString(),
        };
        const reply = blankReply(message.id);
        const chat = before ?? emptyChat();
        set((s) => {
          const now = new Date().toISOString();
          const title = content.trim().replace(/\s+/g, " ").slice(0, 48) || attachments[0]?.name || "New chat";
          return {
            chats: {
              ...s.chats,
              [conversationId]: {
                ...chat,
                messages: [...chat.messages, message, reply],
                leafId: reply.id,
                streaming: reply.id,
                activity: { status: "thinking" },
              },
            },
            conversations: isNew
              ? [{ id: conversationId, title, pinned: false, updated_at: now }, ...s.conversations]
              : s.conversations.map((c) => (c.id === conversationId ? { ...c, updated_at: now } : c)),
          };
        });
        void run(
          conversationId,
          reply,
          { message: { id: message.id, parentId, content: message.content, attachmentIds: attachments.map((a) => a.id) } },
          () => {
            window.dispatchEvent(
              new CustomEvent("restore-draft", { detail: { conversationId: isNew ? null : conversationId, content, attachments } }),
            );
            if (isNew) {
              set((s) => {
                const { [conversationId]: _gone, ...chats } = s.chats;
                return { chats, conversations: s.conversations.filter((c) => c.id !== conversationId) };
              });
              goTo("/chat", true);
            } else if (before) {
              patchChat(conversationId, { messages: before.messages, leafId: before.leafId });
            }
          },
        );
      },

      regenerate: (conversationId, assistant) => {
        const before = get().chats[conversationId];
        if (!before || !assistant.parent_id || controllers.has(conversationId)) return;
        const reply = blankReply(assistant.parent_id);
        patchChat(conversationId, {
          messages: [...before.messages, reply],
          leafId: reply.id,
          streaming: reply.id,
          activity: { status: "thinking" },
        });
        void run(conversationId, reply, { parentId: assistant.parent_id }, () =>
          patchChat(conversationId, { messages: before.messages, leafId: before.leafId }),
        );
      },

      stop: (conversationId) => controllers.get(conversationId)?.abort(),

      selectBranch: (conversationId, messageId) => {
        const chat = get().chats[conversationId];
        if (!chat || chat.streaming) return;
        const leafId = latestLeaf(chat.messages, messageId);
        patchChat(conversationId, { leafId });
        api(`/api/conversations/${conversationId}`, { method: "PATCH", body: { current_leaf_id: leafId } }).catch((e) =>
          get().toast(messageOf(e), "error"),
        );
      },

      renameChat: async (id, title) => {
        const before = get().conversations.find((c) => c.id === id)?.title ?? title;
        patchConversation(id, { title });
        try {
          await api(`/api/conversations/${id}`, { method: "PATCH", body: { title } });
        } catch (error) {
          patchConversation(id, { title: before });
          get().toast(messageOf(error), "error");
        }
      },

      pinChat: async (id, pinned) => {
        patchConversation(id, { pinned });
        try {
          await api(`/api/conversations/${id}`, { method: "PATCH", body: { pinned } });
        } catch (error) {
          patchConversation(id, { pinned: !pinned });
          get().toast(messageOf(error), "error");
        }
      },

      deleteChat: async (id) => {
        controllers.get(id)?.abort();
        try {
          await api(`/api/conversations/${id}`, { method: "DELETE" });
        } catch (error) {
          get().toast(messageOf(error), "error");
          throw error;
        }
        if (window.location.pathname === `/chat/${id}`) goTo("/chat");
        set((s) => {
          const { [id]: _gone, ...chats } = s.chats;
          return { chats, conversations: s.conversations.filter((c) => c.id !== id) };
        });
      },

      resolveMemory: async (conversationId, memory, approve) => {
        try {
          if (approve) {
            await api(`/api/memories/${memory.id}`, { method: "PATCH", body: { status: "active" } });
            patchChat(conversationId, (c) => ({ memories: { ...c.memories, [memory.id]: { ...memory, status: "active" } } }));
          } else {
            await api(`/api/memories/${memory.id}`, { method: "DELETE" });
            patchChat(conversationId, (c) => {
              const { [memory.id]: _gone, ...memories } = c.memories;
              return { memories };
            });
          }
        } catch (error) {
          get().toast(messageOf(error), "error");
        }
      },
    };
  });
}

const StoreContext = createContext<StoreApi<AppState> | null>(null);

export function AppProvider({ initial, children }: { initial: InitialData; children: ReactNode }) {
  // One store per mounted app: module-level state would be shared between users during server rendering.
  const [store] = useState(() => createAppStore(initial));
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useApp<T>(selector: (state: AppState) => T): T {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useApp must be used inside AppProvider");
  return useStore(store, selector);
}
export function useAppStore() {
  return useContext(StoreContext)!;
}
