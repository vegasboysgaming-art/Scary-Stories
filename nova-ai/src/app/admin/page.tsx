import clsx from "clsx";
import Link from "next/link";
import { DailyChart } from "@/components/admin/daily-chart";
import { isProviderConfigured, PROVIDERS } from "@/lib/ai/registry";
import { compact, money, whole } from "@/lib/format";
import { requireAdminPage } from "@/lib/server/admin-page";
import { must } from "@/lib/server/http";
import { getAllModels, getSettings } from "@/lib/server/settings";
import { adminClient } from "@/lib/supabase/admin";
import type { Provider } from "@/lib/types";

interface Overview {
  users_total: number;
  users_new: number;
  users_active: number;
  errors_open: number;
  requests: number;
  cost: number;
  month_cost: number;
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
  median_first_token_ms: number | null;
  daily: { day: string; requests: number; active_users: number; cost: number }[];
  by_model: { provider: string; model_id: string; requests: number; input_tokens: number; output_tokens: number; cost: number }[];
  by_user: { user_id: string; email: string; requests: number; cost: number }[];
}

const RANGES = [7, 30, 90];

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdminPage();
  const requested = Number((await searchParams).days);
  const days = RANGES.includes(requested) ? requested : 30;
  const [overview, settings, models, tools, jobs, reports, offers] = await Promise.all([
    adminClient()
      .rpc("admin_overview", { p_days: days })
      .then((r) => must(r) as Overview),
    getSettings(),
    getAllModels(),
    adminClient()
      .rpc("admin_tools", { p_since: new Date(new Date().getTime() - days * 86_400_000).toISOString() })
      .then((r) => must(r) as { kind: string; provider: string; requests: number; people: number; failures: number; cost: number }[]),
    adminClient().from("creations").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]),
    adminClient().from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    adminClient().from("subscriptions").select("plan_id").in("status", ["active", "trialing", "past_due"]).then((r) => must(r) as { plan_id: string }[]),
  ]);
  const ready = models.filter((m) => m.enabled && isProviderConfigured(m.provider));
  const budget = settings.monthly_budget_usd;
  const used = budget ? overview.month_cost / budget : 0;
  const topCost = Math.max(...overview.by_model.map((m) => m.cost), 0);

  const stats: { label: string; value: string; note?: string }[] = [
    { label: "Active users", value: whole(overview.users_active), note: `${whole(overview.users_total)} registered, ${whole(overview.users_new)} new` },
    { label: "Messages", value: whole(overview.requests), note: `${whole(overview.web_searches)} web searches` },
    {
      label: "Estimated cost",
      value: money(overview.cost),
      note: overview.requests ? `${money(overview.cost / overview.requests)} per message` : undefined,
    },
    {
      label: "Typical wait for first word",
      value: overview.median_first_token_ms === null ? "No data" : `${(overview.median_first_token_ms / 1000).toFixed(1)}s`,
      note: `${compact(overview.input_tokens)} tokens in, ${compact(overview.output_tokens)} out`,
    },
  ];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Overview</h1>
        <nav aria-label="Date range" className="flex gap-0.5 rounded-xl border border-line bg-panel p-1 text-sm">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin?days=${r}`}
              aria-current={r === days ? "true" : undefined}
              className={clsx("rounded-lg px-3 py-1", r === days ? "bg-raised font-medium shadow-sm ring-1 ring-line-strong" : "text-ink-2 hover:text-ink")}
            >
              {r} days
            </Link>
          ))}
        </nav>
      </div>

      {!ready.length && (
        <p className="mb-5 rounded-xl border border-ember/40 bg-ember-soft px-4 py-3">
          No AI model is ready, so chats won’t work yet. Set at least one provider key on the server ({" "}
          {(["anthropic", "openai", "google", "openrouter"] as Provider[]).map((p) => PROVIDERS[p].envVar).join(", ")}), restart, then check{" "}
          <Link href="/admin/models" className="underline">
            Models
          </Link>
          .
        </p>
      )}
      {overview.errors_open > 0 && (
        <p className="mb-5 rounded-xl border border-ember/40 bg-ember-soft px-4 py-3">
          {whole(overview.errors_open)} unresolved {overview.errors_open === 1 ? "error" : "errors"}.{" "}
          <Link href="/admin/errors" className="underline">
            Review errors
          </Link>
        </p>
      )}

      <dl className="grid divide-line overflow-hidden rounded-2xl border border-line bg-raised max-sm:divide-y sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
        {stats.map((s) => (
          <div key={s.label} className="p-4">
            <dt className="text-sm text-ink-2">{s.label}</dt>
            <dd className="font-display mt-1 text-2xl font-semibold">{s.value}</dd>
            {s.note && <dd className="mt-0.5 text-sm text-ink-3">{s.note}</dd>}
          </div>
        ))}
      </dl>

      <div className="mt-5 rounded-2xl border border-line bg-raised p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-medium">This month’s spend</span>
          <span className="text-sm text-ink-2">
            {money(overview.month_cost)}
            {budget !== null ? ` of ${money(budget)}` : ", with no budget set"}
          </span>
        </div>
        {budget !== null ? (
          <div
            role="meter"
            aria-label="Monthly budget used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.round(used * 100))}
            className="mt-2.5 h-2 overflow-hidden rounded-full bg-ink/10"
          >
            <div className={clsx("h-full rounded-full", used >= 0.9 ? "bg-ember" : "bg-chart")} style={{ width: `${Math.min(100, used * 100)}%` }} />
          </div>
        ) : (
          <p className="mt-1 text-sm text-ink-3">
            Set one in{" "}
            <Link href="/admin/settings" className="text-accent underline">
              Settings
            </Link>{" "}
            and chats will pause when it’s reached.
          </p>
        )}
      </div>

      <p className="mt-4 text-[15px] text-ink-2">
        {whole(offers.length)} paying {offers.length === 1 ? "subscriber" : "subscribers"}. {whole(jobs.count ?? 0)} {jobs.count === 1 ? "generation" : "generations"} in progress.{" "}
        {reports.count ? (
          <Link href="/admin/moderation" className="text-accent underline">
            {whole(reports.count)} community {reports.count === 1 ? "report" : "reports"} to review
          </Link>
        ) : (
          "No community reports waiting."
        )}
      </p>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <DailyChart title="Messages per day" unit="count" data={overview.daily.map((d) => ({ day: d.day, value: d.requests }))} />
        <DailyChart title="Estimated cost per day" unit="usd" data={overview.daily.map((d) => ({ day: d.day, value: d.cost }))} />
      </div>

      <section className="mt-8">
        <h2 className="font-display mb-2.5 text-lg font-semibold">By tool</h2>
        {tools.length ? (
          <div className="overflow-x-auto rounded-2xl border border-line bg-raised">
            <table className="w-full text-[15px]">
              <thead className="text-left text-sm text-ink-2">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Kind of work</th>
                  <th className="px-4 py-2.5 font-medium">Provider</th>
                  <th className="px-4 py-2.5 text-right font-medium">Requests</th>
                  <th className="px-4 py-2.5 text-right font-medium">People</th>
                  <th className="px-4 py-2.5 text-right font-medium">Failed</th>
                  <th className="px-4 py-2.5 text-right font-medium">Est. cost</th>
                </tr>
              </thead>
              <tbody>
                {tools.map((t) => (
                  <tr key={`${t.kind}/${t.provider}`} className="border-t border-line tabular-nums">
                    <td className="px-4 py-2.5 first-letter:uppercase">{t.kind.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2.5 text-ink-2">{t.provider}</td>
                    <td className="px-4 py-2.5 text-right">{whole(t.requests)}</td>
                    <td className="px-4 py-2.5 text-right">{whole(t.people)}</td>
                    <td className={clsx("px-4 py-2.5 text-right", t.failures > 0 && "text-ember")}>{whole(t.failures)}</td>
                    <td className="px-4 py-2.5 text-right">{Number(t.cost) ? money(Number(t.cost)) : <span className="text-ink-3">Not priced</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-3">Nothing has been made in this period.</p>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-display mb-2.5 text-lg font-semibold">Models</h2>
        {overview.by_model.length ? (
          <div className="overflow-x-auto rounded-2xl border border-line bg-raised">
            <table className="w-full text-[15px]">
              <thead className="text-left text-sm text-ink-2">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Model</th>
                  <th className="px-4 py-2.5 text-right font-medium">Requests</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tokens in</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tokens out</th>
                  <th className="w-64 px-4 py-2.5 font-medium">Estimated cost</th>
                </tr>
              </thead>
              <tbody>
                {overview.by_model.map((m) => (
                  <tr key={`${m.provider}/${m.model_id}`} className="border-t border-line">
                    <td className="px-4 py-2.5 whitespace-nowrap">{m.model_id}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{whole(m.requests)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{compact(m.input_tokens)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{compact(m.output_tokens)}</td>
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-3">
                        {m.cost > 0 && <span className="h-3 min-w-0.5 rounded-r bg-chart" style={{ width: `${topCost ? (m.cost / topCost) * 60 : 0}%` }} />}
                        <span className="tabular-nums">{money(m.cost)}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-3">No requests in this period.</p>
        )}
      </section>

      {overview.by_user.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display mb-2.5 text-lg font-semibold">Highest usage</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-raised">
            {overview.by_user.map((u) => (
              <li key={u.user_id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-[15px]">
                <Link href={`/admin/users?q=${encodeURIComponent(u.email)}`} className="min-w-0 truncate hover:underline">
                  {u.email}
                </Link>
                <span className="shrink-0 text-ink-2 tabular-nums">
                  {whole(u.requests)} {u.requests === 1 ? "message" : "messages"}, {money(u.cost)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-8 text-sm text-ink-3">
        Costs are worked out from token counts and the prices you enter. Media models count as nothing until you add a price in Media models. Your provider’s invoice is the final word. Days are in UTC.
      </p>
    </>
  );
}
