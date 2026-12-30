"use client";

import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { copyText } from "@/lib/copy";
import { useApp, useAppStore } from "@/store/app";

export interface ShareInfo {
  id: string;
  title: string;
  conversation_id: string;
  created_at: string;
}

export const shareUrl = (id: string) => `${window.location.origin}/share/${id}`;

export function ShareDialog() {
  const id = useApp((s) => s.shareId);
  const store = useAppStore();
  return (
    <Dialog open={Boolean(id)} onClose={() => store.getState().set({ shareId: null })} title="Share this chat">
      {id && <SharePanel conversationId={id} />}
    </Dialog>
  );
}

function SharePanel({ conversationId }: { conversationId: string }) {
  const toast = useApp((s) => s.toast);
  const [share, setShare] = useState<ShareInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    api<{ shares: ShareInfo[] }>(`/api/shares?conversation=${conversationId}`)
      .then((r) => current && setShare(r.shares[0] ?? null))
      .catch(() => current && setShare(null));
    return () => {
      current = false;
    };
  }, [conversationId]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast(messageOf(error), "error");
    }
    setBusy(false);
  };
  const publish = () =>
    act(async () => {
      const result = await api<{ share: ShareInfo }>("/api/shares", { method: "POST", body: { conversationId } });
      setShare(result.share);
      toast((await copyText(shareUrl(result.share.id))) ? "Link copied" : "Link ready to copy");
    });

  return (
    <>
      <p className="text-ink-2">
        Anyone with the link can read a copy of this chat as it is now. Later messages, your name, your memories and the contents of attached files
        aren’t included.
      </p>
      {share && (
        <div className="mt-4 flex gap-2">
          <input readOnly aria-label="Share link" value={shareUrl(share.id)} onFocus={(e) => e.target.select()} className="field" />
          <Button onClick={async () => toast((await copyText(shareUrl(share.id))) ? "Link copied" : "Select the link to copy it")}>Copy</Button>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        {share ? (
          <>
            <Button
              variant="danger"
              busy={busy}
              onClick={() =>
                act(async () => {
                  await api(`/api/shares/${share.id}`, { method: "DELETE" });
                  setShare(null);
                  toast("The link no longer works");
                })
              }
            >
              Stop sharing
            </Button>
            <Button variant="secondary" busy={busy} onClick={publish}>
              Update shared copy
            </Button>
          </>
        ) : (
          <Button busy={busy || share === undefined} onClick={publish}>
            Create link
          </Button>
        )}
      </div>
    </>
  );
}
