import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSession } from "./auth";

/**
 * Every admin page calls this itself, as well as the layout: a layout isn't
 * re-run on client navigation, so it can't be the only guard.
 */
export async function requireAdminPage() {
  const session = await getSession();
  if (!session) redirect("/auth/expired?next=/admin");
  if (session.profile.role !== "admin" || session.profile.status !== "active") notFound();
  return session;
}
