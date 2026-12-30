import { z } from "zod";
import { completeText, costOf } from "@/lib/ai";
import { isProviderConfigured, PROVIDERS } from "@/lib/ai/registry";
import { adminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/server/admins";
import { requireAdmin } from "@/lib/server/auth";
import { recordUsage } from "@/lib/server/chat";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import { ModelInput } from "@/lib/server/model-input";
import type { ModelRow } from "@/lib/types";

type Params = { id: string };
const idOf = async (params: Promise<Params>) => z.uuid().parse((await params).id);

export const PATCH = route<Params>("admin", async (request, { params }) => {
  const { user } = await requireAdmin();
  const patch = await readJson(request, ModelInput.partial());
  const { data, error } = await adminClient()
    .from("models")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", await idOf(params))
    .select("*")
    .maybeSingle();
  if (error?.code === "23505") throw new ApiError(409, "Another entry already uses that model ID.");
  if (!error && !data) throw new ApiError(404, "That model no longer exists.");
  const model = must({ data, error });
  await audit(user.id, "model.update", `${model.provider}/${model.model_id}`, patch);
  return Response.json({ model });
});

export const DELETE = route<Params>("admin", async (_request, { params }) => {
  const { user } = await requireAdmin();
  const rows = must(await adminClient().from("models").delete().eq("id", await idOf(params)).select("provider, model_id"));
  if (rows.length) await audit(user.id, "model.delete", `${rows[0].provider}/${rows[0].model_id}`);
  return Response.json({ ok: true });
});

/** Sends the model a tiny real request to confirm the key, the ID and the connection all work. */
export const POST = route<Params>("admin", async (request, { params }) => {
  const { user } = await requireAdmin();
  const { data } = await adminClient().from("models").select("*").eq("id", await idOf(params)).maybeSingle();
  if (!data) throw new ApiError(404, "That model no longer exists.");
  const model = data as ModelRow;
  if (!isProviderConfigured(model.provider)) {
    return Response.json({ ok: false, message: `Set ${PROVIDERS[model.provider].envVar} on the server first.` });
  }
  const startedAt = Date.now();
  try {
    const { text, usage } = await completeText({
      model,
      system: "This is a connection test. Reply with the single word: ready",
      prompt: "Are you there?",
      maxOutputTokens: 2_000,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
    });
    await recordUsage({ userId: user.id, model, kind: "test", usage, cost: costOf(model, usage) });
    if (!text) return Response.json({ ok: false, message: "Connected, but the model sent back an empty reply." });
    return Response.json({ ok: true, message: `Replied in ${((Date.now() - startedAt) / 1000).toFixed(1)}s` });
  } catch (error) {
    // Administrators get the provider's own words; they need them to fix the problem.
    return Response.json({ ok: false, message: (error instanceof Error ? error.message : String(error)).slice(0, 400) });
  }
});
