import "server-only";
import { cache } from "react";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { ApiError } from "./http";

const PROFILE_COLUMNS =
  "id, email, display_name, role, status, daily_message_limit, default_model_id, instructions_enabled, about_you, response_style, memory_enabled, memory_auto_save, voice_uri";

/** The person this site belongs to, named by OWNER_EMAIL on the server. Always an administrator, and no other administrator can change that. */
export const isOwner = (email: string) => {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(owner) && email.trim().toLowerCase() === owner;
};

/** The signed-in user, checked with the auth server, plus their profile. Null when signed out. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", data.user.id).maybeSingle();
  if (!profile) return null;
  // Only a confirmed address counts, or anyone could type the owner's when signing up.
  if (profile.role !== "admin" && data.user.email_confirmed_at && data.user.email && isOwner(data.user.email)) {
    const { error } = await adminClient().from("profiles").update({ role: "admin" }).eq("id", data.user.id);
    if (error) throw new Error(`Database: ${error.message}`);
    profile.role = "admin";
  }
  return { supabase, user: data.user, profile: profile as Profile };
});

export async function requireUser() {
  const session = await getSession();
  if (!session) throw new ApiError(401, "Please sign in again.");
  if (session.profile.status === "suspended") {
    throw new ApiError(403, "This account is suspended. Contact support if you think that's a mistake.");
  }
  return session;
}

export async function requireAdmin() {
  const session = await requireUser();
  if (session.profile.role !== "admin") throw new ApiError(404, "Not found.");
  return session;
}
