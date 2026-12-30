import { NextResponse } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/** Where confirmation emails, password resets and social logins come back to. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const to = (path: string) => NextResponse.redirect(new URL(path, process.env.NEXT_PUBLIC_SITE_URL || url.origin));

  if (code) {
    const { error } = await (await createClient()).auth.exchangeCodeForSession(code);
    if (!error) return to(next);
    // The email was opened in a different browser from the one used to sign up. The address
    // is confirmed all the same; only the automatic sign-in isn't possible.
    return to(next === "/reset-password" ? "/forgot-password?error=browser" : "/login?notice=confirmed");
  }
  const reason = url.searchParams.get("error_code");
  return to(reason === "otp_expired" ? "/login?error=expired" : "/login?error=link");
}
