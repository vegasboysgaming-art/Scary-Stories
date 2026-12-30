import { SettingsForm } from "@/components/admin/settings-form";
import { fullDate } from "@/lib/format";
import { requireAdminPage } from "@/lib/server/admin-page";
import { must } from "@/lib/server/http";
import { getAllModels, getSettings } from "@/lib/server/settings";
import { adminClient } from "@/lib/supabase/admin";

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const [settings, models, log] = await Promise.all([
    getSettings(),
    getAllModels(),
    adminClient()
      .from("audit_log")
      .select("id, action, target, created_at, profiles(email)")
      .order("created_at", { ascending: false })
      .limit(20)
      .then((r) => must(r) as unknown as { id: number; action: string; target: string; created_at: string; profiles: { email: string } | null }[]),
  ]);
  return (
    <>
      <h1 className="font-display mb-5 text-2xl font-semibold">Settings</h1>
      <SettingsForm settings={settings} models={models.map((m) => ({ id: m.id, name: m.display_name }))} />
      <h2 className="font-display mt-10 mb-2.5 text-lg font-semibold">Recent admin activity</h2>
      {log.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-raised text-[15px]">
          {log.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5">
              <span className="wrap-anywhere">
                {l.profiles?.email ?? "Deleted user"}: {l.action.replace(".", " ")} <span className="text-ink-2">{l.target}</span>
              </span>
              <span className="text-ink-3">{fullDate(l.created_at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-3">Changes made by administrators will be listed here.</p>
      )}
    </>
  );
}
