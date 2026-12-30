"use client";

import { Notice } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui";
import { useAdmin } from "./use-admin";

export interface ErrorRow {
  id: number;
  source: string;
  message: string;
  detail: Record<string, unknown>;
  resolved: boolean;
  created_at: string;
  profiles: { email: string } | null;
}

export function ErrorList({ rows, resolved }: { rows: ErrorRow[]; resolved: boolean }) {
  const { busy, notice, run } = useAdmin();
  if (!rows.length) {
    return (
      <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-ink-3">
        {resolved ? "Nothing has been resolved yet." : "No open errors."}
      </p>
    );
  }
  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start gap-3 px-4 py-3">
            <details className="min-w-0 flex-1">
              <summary className="wrap-anywhere">
                <span className="font-medium">{r.message.slice(0, 240)}</span>
                <span className="mt-0.5 block text-sm text-ink-3">
                  {r.source}, {new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ")} UTC
                  {r.profiles && `, ${r.profiles.email}`}
                </span>
              </summary>
              <pre tabIndex={0} className="mt-2 max-h-72 overflow-auto rounded-lg bg-code p-3 font-mono text-[13px]">
                {Object.entries(r.detail)
                  .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
                  .join("\n") || "No further detail."}
              </pre>
            </details>
            <Button size="sm" variant="secondary" busy={busy} onClick={() => run("/api/admin/errors", "PATCH", { id: r.id, resolved: !resolved })}>
              {resolved ? "Reopen" : "Resolve"}
            </Button>
          </li>
        ))}
      </ul>
      {!resolved && rows.length > 1 && (
        <Button className="mt-4" variant="secondary" busy={busy} onClick={() => run("/api/admin/errors", "PATCH", { resolved: true })}>
          Resolve all
        </Button>
      )}
    </>
  );
}
