import { requireUser } from "@/lib/server/auth";
import { assertNotLastAdmin } from "@/lib/server/admins";
import { deleteAccount } from "@/lib/server/cleanup";
import { route } from "@/lib/server/http";

export const DELETE = route("account", async () => {
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "admin") await assertNotLastAdmin(user.id);
  await deleteAccount(user.id);
  await supabase.auth.signOut({ scope: "local" });
  return Response.json({ ok: true });
});
