import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/** Optional: works across browsers when Supabase email templates link here with {{ .TokenHash }}. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const to = (path: string) => NextResponse.redirect(new URL(path, process.env.NEXT_PUBLIC_SITE_URL || url.origin));
  if (token_hash && type) {
    const { error } = await (await createClient()).auth.verifyOtp({ token_hash, type });
    if (!error) return to(type === "recovery" ? "/reset-password" : safeNext(url.searchParams.get("next")));
  }
  return to("/login?error=expired");
}
