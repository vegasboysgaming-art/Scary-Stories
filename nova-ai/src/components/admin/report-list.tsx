"use client";

import { Notice } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui";
import { fullDate } from "@/lib/format";
import { useAdmin } from "./use-admin";

export interface Report {
  id: string;
  reason: string;
  status: "open" | "removed" | "dismissed";
  date: string;
  kind: "post" | "comment";
  text: string;
  mime: string | null;
  url: string | null;
}

export function ReportList({ reports }: { reports: Report[] }) {
  const { busy, notice, run } = useAdmin();
  if (!reports.length) return <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-ink-3">Nothing has been reported.</p>;
  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <ul className="space-y-3">
        {reports.map((r) => (
          <li key={r.id} className="flex flex-wrap gap-4 rounded-2xl border border-line bg-raised p-4">
            {r.url && (
              <div className="w-52 shrink-0">
                {r.mime?.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.url} alt="The reported post" className="rounded-lg" />
                ) : r.mime?.startsWith("video/") ? <video src={r.url} controls preload="metadata" className="rounded-lg" /> : <audio src={r.url} controls preload="none" className="w-full" />}
              </div>
            )}
            <div className="min-w-60 flex-1">
              <p className="wrap-anywhere">{r.text}</p>
              <p className="mt-2 text-[15px] text-ink-2 wrap-anywhere">Reported as: {r.reason}</p>
              <p className="mt-1 text-sm text-ink-3">{r.kind === "post" ? "Post" : "Comment"}, {fullDate(r.date)}, {r.status === "open" ? "waiting for you" : r.status === "removed" ? "hidden" : "allowed"}</p>
              <div className="mt-3 flex gap-2">
                {r.status !== "removed" && <Button size="sm" variant="danger" disabled={busy} onClick={() => run(`/api/admin/reports/${r.id}`, "PATCH", { status: "removed" }, "Hidden from the community.")}>Hide it</Button>}
                {r.status !== "dismissed" && <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(`/api/admin/reports/${r.id}`, "PATCH", { status: "dismissed" }, "It stays up, and the report is closed.")}>{r.status === "removed" ? "Put it back" : "Leave it up"}</Button>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
