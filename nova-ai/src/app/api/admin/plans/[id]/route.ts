import { z } from "zod";
import { audit } from "@/lib/server/admins";
import { requireAdmin } from "@/lib/server/auth";
import { createPrice, getPlans } from "@/lib/server/billing";
import { ApiError, readJson, route } from "@/lib/server/http";
import { FEATURES } from "@/lib/plans";
import { adminClient } from "@/lib/supabase/admin";
import type { PlanFeature } from "@/lib/types";

const limit = (max: number) => z.number().int().min(0).max(max).nullable();
const Patch = z
  .object({
    name: z.string().trim().min(1).max(40),
    description: z.string().trim().max(200),
    session_credits: limit(100_000_000),
    week_credits: limit(100_000_000),
    credits: limit(100_000_000),
    features: z.array(z.enum(Object.keys(FEATURES) as [PlanFeature, ...PlanFeature[]])),
    max_batch: z.number().int().min(1).max(4),
    max_parallel: z.number().int().min(1).max(50),
    priority: z.number().int().min(0).max(1000),
    max_output: z.number().int().min(1000).max(1_000_000).nullable(),
    /** Creates the price in Stripe and links it, in place of pasting an ID. */
    price: z.object({ amount: z.number().min(0.5).max(100_000), currency: z.string().length(3).toLowerCase(), interval: z.enum(["month", "year"]) }),
    storage_mb: limit(100_000_000),
    stripe_price_id: z.string().trim().regex(/^price_\w+$/, "A Stripe price ID starts with price_").nullable(),
    enabled: z.boolean(),
  })
  .partial()
  .strict();

export const PATCH = route<{ id: string }>("admin", async (request, { params }) => {
  const { user } = await requireAdmin();
  const { price, ...patch } = await readJson(request, Patch);
  const { id } = await params;
  const plan = (await getPlans()).find((p) => p.id === id);
  if (!plan) throw new ApiError(404, "That plan no longer exists.");
  if (id === "free" && (price || patch.stripe_price_id || patch.enabled === false)) throw new ApiError(400, "The Free plan can't be sold or switched off.");
  if (price) patch.stripe_price_id = await createPrice(plan, price);
  const { data, error } = await adminClient().from("plans").update(patch).eq("id", id).select("id");
  if (error?.code === "23505") throw new ApiError(409, "Another plan already uses that Stripe price.");
  if (error) throw new Error(`Database: ${error.message}`);
  if (!data.length) throw new ApiError(404, "That plan no longer exists.");
  await audit(user.id, "plan.update", id, patch);
  return Response.json({ ok: true });
});
