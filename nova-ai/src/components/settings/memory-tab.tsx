"use client";

import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, ConfirmDialog, IconButton, Loading, Switch } from "@/components/ui";
import { brand } from "@/config/brand";
import { api, messageOf } from "@/lib/api";
import type { Memory } from "@/lib/types";
import { useApp, useAppStore } from "@/store/app";

export function MemoryTab() {
  const store = useAppStore();
  const profile = useApp((s) => s.profile);
  const allowed = useApp((s) => s.features.memory);
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState("");
  const [editing, setEditing] = useState<{ id: string; content: string } | null>(null);
  const [clearing, setClearing] = useState(false);
  const { toast, updateProfile } = store.getState();

  useEffect(() => {
    api<{ memories: Memory[] }>("/api/memories")
      .then((r) => setMemories(r.memories))
      .catch(() => setFailed(true));
  }, []);

  const attempt = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      toast(messageOf(error), "error");
    }
  };
  const patch = (id: string, body: { content?: string; status?: "active" }) =>
    attempt(async () => {
      const { memory } = await api<{ memory: Memory }>(`/api/memories/${id}`, { method: "PATCH", body });
      setMemories((list) => list!.map((m) => (m.id === id ? memory : m)));
      setEditing(null);
    });
  const remove = (id: string) =>
    attempt(async () => {
      await api(`/api/memories/${id}`, { method: "DELETE" });
      setMemories((list) => list!.filter((m) => m.id !== id));
    });

  const pending = memories?.filter((m) => m.status === "pending") ?? [];
  const active = memories?.filter((m) => m.status === "active") ?? [];

  const row = (m: Memory) => (
    <li key={m.id} className="flex items-start gap-1 py-2.5 pr-1 pl-3.5">
      {editing?.id === m.id ? (
        <form
          className="flex flex-1 flex-col gap-2 py-1 pr-2"
          onSubmit={(e) => {
            e.preventDefault();
            void patch(m.id, { content: editing.content });
          }}
        >
          <textarea
            autoFocus
            aria-label="Edit memory"
            maxLength={500}
            className="field"
            value={editing.content}
            onChange={(e) => setEditing({ id: m.id, content: e.target.value })}
          />
          <span className="flex gap-2">
            <Button size="sm" type="submit" disabled={!editing.content.trim()}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </span>
        </form>
      ) : (
        <>
          <span className="min-w-0 flex-1 py-1 text-[15px] wrap-anywhere">{m.content}</span>
          {m.status === "pending" && (
            <IconButton label="Approve" className="size-8 text-accent" onClick={() => void patch(m.id, { status: "active" })}>
              <Check size={16} />
            </IconButton>
          )}
          <IconButton label="Edit" className="size-8" onClick={() => setEditing({ id: m.id, content: m.content })}>
            <Pencil size={15} />
          </IconButton>
          <IconButton label="Delete" className="size-8" onClick={() => void remove(m.id)}>
            <Trash2 size={15} />
          </IconButton>
        </>
      )}
    </li>
  );

  if (!allowed) return <p className="text-ink-2">Memory is turned off for this site at the moment.</p>;
  return (
    <div>
      <div className="divide-y divide-line border-y border-line">
        <Switch
          label="Use memory"
          description={`${brand.assistant} can use what's saved here in any chat. Turning this off keeps your memories but stops using them.`}
          checked={profile.memory_enabled}
          onChange={(memory_enabled) => void updateProfile({ memory_enabled }).catch(() => {})}
        />
        <Switch
          label="Save without asking"
          description={`When off, ${brand.assistant} asks you before remembering anything.`}
          disabled={!profile.memory_enabled}
          checked={profile.memory_auto_save}
          onChange={(memory_auto_save) => void updateProfile({ memory_auto_save }).catch(() => {})}
        />
      </div>
      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void attempt(async () => {
            const { memory } = await api<{ memory: Memory }>("/api/memories", { method: "POST", body: { content: adding } });
            setMemories((list) => [memory, ...(list ?? [])]);
            setAdding("");
          });
        }}
      >
        <input aria-label="New memory" className="field" placeholder="Add something to remember" maxLength={500} value={adding} onChange={(e) => setAdding(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!adding.trim()}>
          <Plus size={16} /> Add
        </Button>
      </form>
      {failed && <p className="mt-6 text-ember">Your memories didn’t load. Close settings and open them again.</p>}
      {!memories && !failed && <Loading label="Loading memories" />}
      {pending.length > 0 && (
        <>
          <h4 className="mt-6 mb-1.5 text-sm font-medium">Waiting for your approval</h4>
          <ul className="divide-y divide-line rounded-xl border border-accent/50">{pending.map(row)}</ul>
        </>
      )}
      {memories && (
        <>
          <div className="mt-6 mb-1.5 flex items-center justify-between">
            <h4 className="text-sm font-medium">Saved ({active.length})</h4>
            {memories.length > 0 && (
              <button type="button" className="text-sm text-ember hover:underline" onClick={() => setClearing(true)}>
                Delete all
              </button>
            )}
          </div>
          {active.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line">{active.map(row)}</ul>
          ) : (
            <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-ink-3">
              Nothing saved yet. Tell {brand.assistant} “remember that…” in a chat, or add something above.
            </p>
          )}
        </>
      )}
      <ConfirmDialog
        open={clearing}
        onClose={() => setClearing(false)}
        title="Delete all memories?"
        body={<p>{brand.assistant} will forget everything saved here. Your chats aren’t affected.</p>}
        action="Delete all"
        onConfirm={() =>
          attempt(async () => {
            await api("/api/memories", { method: "DELETE" });
            setMemories([]);
          })
        }
      />
    </div>
  );
}
