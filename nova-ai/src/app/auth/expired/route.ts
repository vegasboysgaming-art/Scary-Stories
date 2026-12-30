import { NextResponse } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { getSession } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * A token can still look valid after its session has been ended elsewhere: the account was
 * suspended or deleted, or the person signed out of other devices. This clears the leftover
 * cookies, without which /chat and /login would send the browser back and forth for ever.
 * It does nothing to a session that works.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const to = (path: string) => NextResponse.redirect(new URL(path, process.env.NEXT_PUBLIC_SITE_URL || url.origin));
  if (await getSession()) return to(next);

  const supabase = await createClient();
  const { error } = await supabase.auth.getUser();
  if (error && (!error.status || error.status >= 500)) {
    return new NextResponse("We couldn't check your sign-in just now. Please reload in a moment.", { status: 503 });
  }
  await supabase.auth.signOut({ scope: "local" });
  return to(error?.code === "user_banned" ? "/suspended" : `/login?next=${encodeURIComponent(next)}`);
}
