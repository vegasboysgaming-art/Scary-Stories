import clsx from "clsx";
import Link from "next/link";
import { ErrorList, type ErrorRow } from "@/components/admin/error-list";
import { requireAdminPage } from "@/lib/server/admin-page";
import { must } from "@/lib/server/http";
import { adminClient } from "@/lib/supabase/admin";

export default async function ErrorsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdminPage();
  const resolved = (await searchParams).show === "resolved";
  const rows = must(
    await adminClient()
      .from("error_logs")
      .select("id, source, message, detail, resolved, created_at, profiles(email)")
      .eq("resolved", resolved)
      .order("created_at", { ascending: false })
      .limit(100),
  ) as unknown as ErrorRow[];
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Errors</h1>
        <nav aria-label="Filter" className="flex gap-0.5 rounded-xl border border-line bg-panel p-1 text-sm">
          {[
            { label: "Open", href: "/admin/errors", on: !resolved },
            { label: "Resolved", href: "/admin/errors?show=resolved", on: resolved },
          ].map((t) => (
            <Link key={t.label} href={t.href} aria-current={t.on ? "true" : undefined} className={clsx("rounded-lg px-3 py-1", t.on ? "bg-raised font-medium shadow-sm ring-1 ring-line-strong" : "text-ink-2 hover:text-ink")}>
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <ErrorList rows={rows} resolved={resolved} />
    </>
  );
}
