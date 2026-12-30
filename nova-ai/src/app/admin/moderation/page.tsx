import { ReportList, type Report } from "@/components/admin/report-list";
import { requireAdminPage } from "@/lib/server/admin-page";
import { RULES, type RuleKey } from "@/lib/ai/rules";
import { fullDate } from "@/lib/format";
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
  const blocks = must(
    await db.from("safety_blocks").select("id, area, rule, excerpt, created_at, profiles(email)").order("created_at", { ascending: false }).limit(50),
  ) as unknown as { id: number; area: string; rule: string; excerpt: string; created_at: string; profiles: { email: string } }[];
  return (
    <>
      <h1 className="font-display mb-1 text-2xl font-semibold">Reports</h1>
      <p className="mb-5 max-w-2xl text-ink-2">Things people flagged in the community. Hiding a post takes it out of every feed; the person keeps their original.</p>
      <ReportList reports={reports} />
      <h2 className="font-display mt-10 mb-1 text-xl font-semibold">Refused by the safety check</h2>
      <p className="mb-5 max-w-2xl text-ink-2">Requests that broke the rules and were never made. If someone keeps trying, suspend them in Users.</p>
      {blocks.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
          {blocks.map((b) => (
            <li key={b.id} className="px-4 py-3">
              <p className="font-medium">{RULES[b.rule as RuleKey]?.label ?? "Declined"}</p>
              <p className="break-words text-ink-2">{b.excerpt}</p>
              <p className="mt-1 text-sm break-words text-ink-3">{b.profiles.email}, {b.area}, {fullDate(b.created_at)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-ink-3">Nothing has been refused.</p>
      )}
    </>
  );
}
