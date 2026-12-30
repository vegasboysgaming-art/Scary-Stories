import { adminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/server/admins";
import { requireAdmin } from "@/lib/server/auth";
import { ApiError, must, readJson, route } from "@/lib/server/http";
import { ModelInput } from "@/lib/server/model-input";

export const POST = route("admin", async (request) => {
  const { user } = await requireAdmin();
  const input = await readJson(request, ModelInput);
  const { data, error } = await adminClient().from("models").insert(input).select("*").single();
  if (error?.code === "23505") throw new ApiError(409, "That model has already been added.");
  const model = must({ data, error });
  await audit(user.id, "model.add", `${input.provider}/${input.model_id}`);
  return Response.json({ model });
});
