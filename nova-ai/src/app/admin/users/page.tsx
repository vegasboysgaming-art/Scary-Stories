import Link from "next/link";
import { UserTable, type AdminUser } from "@/components/admin/user-table";
import { buttonClass } from "@/lib/button-class";
import { whole } from "@/lib/format";
import { isOwner } from "@/lib/server/auth";
import { getPlans } from "@/lib/server/billing";
import { requireAdminPage } from "@/lib/server/admin-page";
import { must } from "@/lib/server/http";
import { getSettings } from "@/lib/server/settings";
import { adminClient } from "@/lib/supabase/admin";

const PAGE = 50;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { user } = await requireAdminPage();
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 200);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const [users, settings, plans] = await Promise.all([
    adminClient()
      .rpc("admin_users", { p_search: q, p_limit: PAGE, p_offset: (page - 1) * PAGE })
      .then((r) => must(r) as (AdminUser & { total: number })[]),
    getSettings(),
    getPlans(),
  ]);
  const total = users[0]?.total ?? 0;
  const link = (p: number) => `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Users</h1>
        <form className="flex w-full gap-2 sm:w-80">
          <input type="search" name="q" defaultValue={q} aria-label="Search users" placeholder="Search by name or email" className="field" />
          <button className={buttonClass("secondary")}>Search</button>
        </form>
      </div>
      {users.length ? (
        <UserTable key={`${q}-${page}`} users={users.map((u) => ({ ...u, owner: isOwner(u.email) }))} plans={plans.map((p) => ({ id: p.id, name: p.name }))} currentUserId={user.id} defaultLimit={settings.daily_message_limit} />
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-ink-3">{q ? `Nobody matches “${q}”.` : "Nobody has signed up yet."}</p>
      )}
      {total > PAGE && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm text-ink-2">
          <span>
            {whole((page - 1) * PAGE + 1)} to {whole(Math.min(page * PAGE, total))} of {whole(total)}
          </span>
          <span className="flex gap-2">
            {page > 1 && (
              <Link className={buttonClass("secondary", "sm")} href={link(page - 1)}>
                Previous
              </Link>
            )}
            {page * PAGE < total && (
              <Link className={buttonClass("secondary", "sm")} href={link(page + 1)}>
                Next
              </Link>
            )}
          </span>
        </nav>
      )}
      <p className="mt-6 text-sm text-ink-3">Administrators can see how much someone uses the service, but not what they write.</p>
    </>
  );
}
