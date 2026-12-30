import { ReportList, type Report } from "@/components/admin/report-list";
import { requireAdminPage } from "@/lib/server/admin-page";
import { must } from "@/lib/server/http";
import { CREATIONS } from "@/lib/server/media";
import { adminClient } from "@/lib/supabase/admin";

export default async function ModerationPage() {
  await requireAdminPage();
  const db = adminClient();
  const rows = must(
    await db.from("reports")
      .select("id, reason, status, created_at, posts(id, caption, hidden, creations(title, mime, storage_path)), post_comments(id, body, hidden)")
      .order("status", { ascending: false }).order("created_at", { ascending: false }).limit(100),
  ) as unknown as { id: string; reason: string; status: Report["status"]; created_at: string; posts: { id: string; caption: string; hidden: boolean; creations: { title: string; mime: string | null; storage_path: string | null } | null } | null; post_comments: { id: string; body: string; hidden: boolean } | null }[];
  const paths = rows.flatMap((r) => r.posts?.creations?.storage_path ?? []);
  const links = paths.length ? ((await db.storage.from(CREATIONS).createSignedUrls(paths, 900)).data ?? []) : [];
  const reports: Report[] = rows.map((r) => ({
    id: r.id, reason: r.reason, status: r.status, date: r.created_at, kind: r.posts ? "post" : "comment", text: r.posts ? [r.posts.creations?.title, r.posts.caption].filter(Boolean).join(": ") : (r.post_comments?.body ?? ""),
    mime: r.posts?.creations?.mime ?? null, url: links.find((l) => l.path === r.posts?.creations?.storage_path)?.signedUrl ?? null,
  }));
  return (
    <>
      <h1 className="font-display mb-1 text-2xl font-semibold">Reports</h1>
      <p className="mb-5 max-w-2xl text-ink-2">Things people flagged in the community. Hiding a post takes it out of every feed; the person keeps their original.</p>
      <ReportList reports={reports} />
    </>
  );
}
