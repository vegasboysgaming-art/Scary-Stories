import { MediaManager } from "@/components/admin/media-manager";
import { MEDIA_PROVIDERS, mediaReady } from "@/lib/media/registry";
import type { MediaModel } from "@/lib/media/types";
import { requireAdminPage } from "@/lib/server/admin-page";
import { must } from "@/lib/server/http";
import { adminClient } from "@/lib/supabase/admin";

export default async function MediaPage() {
  await requireAdminPage();
  const models = must(await adminClient().from("media_models").select("*").order("kind").order("sort_order")) as MediaModel[];
  return <MediaManager models={models.map((m) => ({ ...m, credits: Number(m.credits), price_usd: m.price_usd === null ? null : Number(m.price_usd), provider_name: MEDIA_PROVIDERS[m.provider].label, connected: mediaReady(m.provider) }))} />;
}
