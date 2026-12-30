"use client";

import { FileText, X } from "lucide-react";
import { Mark } from "@/components/logo";
import type { AttachmentRef } from "@/lib/types";

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

export function AttachmentCard({
  file,
  preview,
  uploading,
  onRemove,
}: {
  file: Pick<AttachmentRef, "name" | "kind" | "size" | "pages"> & { id?: string };
  preview?: string;
  uploading?: boolean;
  onRemove?: () => void;
}) {
  const src = preview ?? (file.id ? `/api/files/${file.id}` : undefined);
  const body =
    file.kind === "image" && src ? (
      // Private files behind a signed redirect, so the image optimiser can't be used.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={file.name} className={onRemove ? "size-16 object-cover" : "max-h-72 max-w-full object-contain"} />
    ) : (
      <span className="flex h-16 w-56 items-center gap-3 px-3">
        <FileText size={22} className="shrink-0 text-accent" />
        <span className="min-w-0 text-left">
          <span className="block truncate text-sm font-medium">{file.name}</span>
          <span className="block text-[13px] text-ink-3">
            {uploading ? "Reading…" : file.pages ? `${file.pages} ${file.pages === 1 ? "page" : "pages"}` : size(file.size)}
          </span>
        </span>
      </span>
    );
  return (
    <div className="relative">
      {file.id && !onRemove ? (
        <a
          href={`/api/files/${file.id}`}
          target="_blank"
          rel="noreferrer"
          className="block overflow-hidden rounded-xl border border-line bg-raised hover:border-line-strong"
        >
          {body}
        </a>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">{body}</div>
      )}
      {uploading && (
        <span className="absolute inset-0 grid place-items-center rounded-xl bg-raised/70" role="status" aria-label={`Uploading ${file.name}`}>
          <Mark size={24} live />
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          onClick={onRemove}
          className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border border-line-strong bg-raised text-ink-2 hover:text-ink"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}
