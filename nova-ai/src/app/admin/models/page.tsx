import { ModelManager } from "@/components/admin/model-manager";
import { isProviderConfigured, PROVIDERS } from "@/lib/ai/registry";
import { requireAdminPage } from "@/lib/server/admin-page";
import { getAllModels, getSettings } from "@/lib/server/settings";
import type { Provider } from "@/lib/types";

export default async function ModelsPage() {
  await requireAdminPage();
  const [models, settings] = await Promise.all([getAllModels(), getSettings()]);
  const providers = (Object.keys(PROVIDERS) as Provider[]).map((id) => ({
    id,
    label: PROVIDERS[id].label,
    envVar: PROVIDERS[id].envVar,
    keyUrl: PROVIDERS[id].keyUrl,
    ready: isProviderConfigured(id),
  }));
  return (
    <ModelManager
      models={models.map((m) => ({
        ...m,
        input_price: Number(m.input_price),
        output_price: Number(m.output_price),
        cache_read_price: Number(m.cache_read_price),
        cache_write_price: Number(m.cache_write_price),
      }))}
      providers={providers}
      defaultModelId={settings.default_model_id}
      utilityModelId={settings.utility_model_id}
    />
  );
}
