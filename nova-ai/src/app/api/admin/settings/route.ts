import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/server/admins";
import { requireAdmin } from "@/lib/server/auth";
import { must, readJson, route } from "@/lib/server/http";

const Patch = z
  .object({
    signups_enabled: z.boolean(),
    maintenance_mode: z.boolean(),
    announcement: z.string().trim().max(300),
    default_model_id: z.uuid().nullable(),
    utility_model_id: z.uuid().nullable(),
    daily_message_limit: z.number().int().min(0).max(1_000_000),
    per_minute_limit: z.number().int().min(1).max(10_000),
    monthly_budget_usd: z.number().min(0).max(10_000_000).nullable(),
    disabled_tools: z.array(z.enum(["image", "video", "audio", "music", "code", "research", "documents", "community"])),
    credits_per_usd: z.number().int().min(1).max(100_000),
    max_running_jobs: z.number().int().min(1).max(1000),
    web_search_enabled: z.boolean(),
    uploads_enabled: z.boolean(),
    sharing_enabled: z.boolean(),
    memory_enabled: z.boolean(),
    system_prompt_extra: z.string().max(8000),
  })
  .partial()
  .strict();

export const PATCH = route("admin", async (request) => {
  const { user } = await requireAdmin();
  const patch = await readJson(request, Patch);
  must(
    await adminClient()
      .from("app_settings")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", true)
      .select("id"),
  );
  await audit(user.id, "settings.update", "platform", patch);
  return Response.json({ ok: true });
});
