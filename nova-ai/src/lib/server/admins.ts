import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { ApiError, must } from "./http";

/** Stops the platform from being left with nobody who can manage it. */
export async function assertNotLastAdmin(userId: string) {
  const admins = must(await adminClient().from("profiles").select("id").eq("role", "admin").eq("status", "active"));
  if (admins.length === 1 && admins[0].id === userId) {
    throw new ApiError(409, "This is the only administrator. Make someone else an administrator first.");
  }
}

export async function audit(actorId: string, action: string, target: string, detail: Record<string, unknown> = {}) {
  must(await adminClient().from("audit_log").insert({ actor_id: actorId, action, target, detail }).select("id"));
}
