import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/shell";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { getSession } from "@/lib/server/auth";
import { getOffers, getPlan } from "@/lib/server/billing";
import { listConversations } from "@/lib/server/conversations";
import { getMediaModels, toMediaOption } from "@/lib/server/media";
import { getSettings, getUsableModels, toFeatures, toOption } from "@/lib/server/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/auth/expired");
  if (session.profile.status === "suspended") redirect("/suspended");
  const { supabase, profile, user } = session;

  const [settings, models, list, store, plan, media, offers] = await Promise.all([
    getSettings(),
    getUsableModels(),
    listConversations(supabase),
    cookies(),
    getPlan(profile),
    getMediaModels(),
    getOffers(),
    supabase.from("profiles").update({ last_active_at: new Date().toISOString() }).eq("id", user.id),
  ]);
  const open = models.filter((m) => m.min_rank <= plan.rank).sort((a, b) => b.min_rank - a.min_rank || a.sort_order - b.sort_order);
  const usable = new Set(open.map((m) => m.id));
  const defaultModelId =
    [profile.default_model_id, settings.default_model_id].find((id) => id && usable.has(id)) ?? open[0]?.id ?? models[0]?.id ?? null;

  return (
    <AppShell
      initial={{
        profile,
        plan,
        models: models.map(toOption),
        mediaModels: media.filter((m) => m.enabled).map(toMediaOption),
        offers,
        defaultModelId,
        features: toFeatures(settings),
        conversations: list.conversations,
        more: list.more,
        theme: parseTheme(store.get(THEME_COOKIE)?.value),
      }}
    >
      {children}
    </AppShell>
  );
}
