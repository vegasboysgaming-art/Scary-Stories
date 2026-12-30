import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ChatApp } from "@/components/chat/chat-app";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { getSession } from "@/lib/server/auth";
import { getPlan } from "@/lib/server/billing";
import { listConversations } from "@/lib/server/conversations";
import { getSettings, getUsableModels, toFeatures, toOption } from "@/lib/server/settings";

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/auth/expired");
  if (session.profile.status === "suspended") redirect("/suspended");
  const { supabase, profile, user } = session;

  const [settings, models, list, store, plan] = await Promise.all([
    getSettings(),
    getUsableModels(),
    listConversations(supabase),
    cookies(),
    getPlan(profile),
    supabase.from("profiles").update({ last_active_at: new Date().toISOString() }).eq("id", user.id),
  ]);
  const usable = new Set(models.map((m) => m.id));
  const defaultModelId =
    [profile.default_model_id, settings.default_model_id].find((id) => id && usable.has(id)) ?? models[0]?.id ?? null;

  return (
    <>
      <ChatApp
        initial={{
          profile,
          plan,
          models: models.map(toOption),
          defaultModelId,
          features: toFeatures(settings),
          conversations: list.conversations,
          more: list.more,
          theme: parseTheme(store.get(THEME_COOKIE)?.value),
        }}
      />
      {children}
    </>
  );
}
