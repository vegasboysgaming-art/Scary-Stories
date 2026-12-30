"use client";

import { Copy, ExternalLink, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { shareUrl, type ShareInfo } from "@/components/chat/share-dialog";
import { IconButton, Loading } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { copyText } from "@/lib/copy";
import { useApp } from "@/store/app";

export function SharedTab() {
  const toast = useApp((s) => s.toast);
  const [shares, setShares] = useState<ShareInfo[] | null>(null);
  useEffect(() => {
    api<{ shares: ShareInfo[] }>("/api/shares")
      .then((r) => setShares(r.shares))
      .catch((e) => {
        toast(messageOf(e), "error");
        setShares([]);
      });
  }, [toast]);

  if (!shares) return <Loading label="Loading links" />;
  if (!shares.length) {
    return (
      <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-ink-3">
        You haven’t shared any chats. Use the share button at the top of a chat to make a link.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {shares.map((s) => (
        <li key={s.id} className="flex items-center gap-1 py-2 pr-1 pl-3.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{s.title}</span>
            <span className="block text-sm text-ink-3">Shared {new Date(s.created_at).toLocaleDateString()}</span>
          </span>
          <IconButton label="Copy link" onClick={async () => toast((await copyText(shareUrl(s.id))) ? "Link copied" : "Couldn't copy the link")}>
            <Copy size={16} />
          </IconButton>
          <a href={`/share/${s.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${s.title}`} title="Open" className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-ink/8 hover:text-ink">
            <ExternalLink size={16} />
          </a>
          <IconButton
            label="Stop sharing"
            onClick={async () => {
              try {
                await api(`/api/shares/${s.id}`, { method: "DELETE" });
                setShares((list) => list!.filter((x) => x.id !== s.id));
                toast("The link no longer works");
              } catch (error) {
                toast(messageOf(error), "error");
              }
            }}
          >
            <Trash2 size={16} />
          </IconButton>
        </li>
      ))}
    </ul>
  );
}
