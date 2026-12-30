import { z } from "zod";
import { audit } from "@/lib/server/admins";
import { requireAdmin } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import { adminClient } from "@/lib/supabase/admin";

const Patch = z
  .object({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(200),
    endpoints: z.record(z.string().max(40), z.string().trim().min(1).max(200)),
    enabled: z.boolean(),
    price_usd: z.number().min(0).max(10_000).nullable(),
    min_rank: z.number().int().min(0).max(9),
    setting_ranks: z.record(z.string().max(20), z.number().int().min(0).max(9)),
    credits: z.number().min(0).max(100_000),
    factors: z.record(z.string().max(20), z.number().min(0).max(1000)),
  })
  .partial()
  .strict();

export const PATCH = route<{ id: string }>("admin", async (request, { params }) => {
  const { user } = await requireAdmin();
  const patch = await readJson(request, Patch);
  const { id } = await params;
  if (!must(await adminClient().from("media_models").update(patch).eq("id", id).select("id")).length) throw new ApiError(404, "That model no longer exists.");
  await audit(user.id, "media_model.update", id, patch);
  return Response.json({ ok: true });
});
