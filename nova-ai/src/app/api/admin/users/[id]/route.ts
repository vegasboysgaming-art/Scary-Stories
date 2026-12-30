import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { assertNotLastAdmin, audit } from "@/lib/server/admins";
import { isOwner, requireAdmin } from "@/lib/server/auth";
import { deleteAccount } from "@/lib/server/cleanup";
import { ApiError, must, readJson, route } from "@/lib/server/http";

type Params = { id: string };

const Patch = z
  .object({
    role: z.enum(["user", "admin"]),
    status: z.enum(["active", "suspended"]),
    granted_plan: z.string().max(40).nullable(),
    daily_message_limit: z.number().int().min(0).max(1_000_000).nullable(),
  })
  .partial()
  .strict();

async function load(params: Promise<Params>) {
  const id = z.uuid().parse((await params).id);
  const { data } = await adminClient().from("profiles").select("id, email, role").eq("id", id).maybeSingle();
  if (!data) throw new ApiError(404, "That account no longer exists.");
  return data;
}

export const PATCH = route<Params>("admin", async (request, { params }) => {
  const { user } = await requireAdmin();
  const target = await load(params);
  const patch = await readJson(request, Patch);
  if (isOwner(target.email) && (patch.role === "user" || patch.status === "suspended")) throw new ApiError(403, "This is the owner's account. It can't be demoted or suspended.");
  if (target.role === "admin" && (patch.role === "user" || patch.status === "suspended")) await assertNotLastAdmin(target.id);
  must(await adminClient().from("profiles").update(patch).eq("id", target.id).select("id"));
  if (patch.status) {
    // Also blocks new sign-ins and session refreshes, not just this app's own checks.
    const { error } = await adminClient().auth.admin.updateUserById(target.id, {
      ban_duration: patch.status === "suspended" ? "876000h" : "none",
    });
    if (error) throw new Error(`Auth: ${error.message}`);
  }
  await audit(user.id, "user.update", target.email, patch);
  return Response.json({ ok: true });
});

export const DELETE = route<Params>("admin", async (_request, { params }) => {
  const { user } = await requireAdmin();
  const target = await load(params);
  if (target.id === user.id) throw new ApiError(400, "Delete your own account from Settings → Account.");
  if (isOwner(target.email)) throw new ApiError(403, "This is the owner's account. Only the owner can delete it.");
  await deleteAccount(target.id);
  await audit(user.id, "user.delete", target.email);
  return Response.json({ ok: true });
});
