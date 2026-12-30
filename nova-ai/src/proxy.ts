import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/home", "/chat", "/image", "/video", "/audio", "/music", "/code", "/research", "/documents", "/creations", "/community", "/plans", "/admin"];
const isDev = process.env.NODE_ENV === "development";

function contentSecurityPolicy(nonce: string) {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // No arbitrary image hosts: a prompt-injected image URL could otherwise leak chat contents.
    `img-src 'self' blob: data: ${supabase}`,
    `connect-src 'self' ${supabase}${isDev ? " ws:" : ""}`,
    "font-src 'self' data:",
    `media-src 'self' blob: data: ${supabase}`,
    "frame-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Code someone is previewing: an origin of its own, with scripts allowed and every way out closed. */
const SANDBOX = [
  "sandbox allow-scripts allow-modals allow-forms allow-pointer-lock", "default-src 'none'", "script-src 'unsafe-inline' 'unsafe-eval' data: blob:", "style-src 'unsafe-inline' data:",
  "img-src data: blob:", "media-src data: blob:", "font-src data:", "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "frame-ancestors 'self'",
].join("; ");

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/sandbox") {
    const response = NextResponse.next();
    response.headers.set("Content-Security-Policy", SANDBOX);
    response.headers.set("X-Frame-Options", "SAMEORIGIN");
    return response;
  }

  // Cookie-authenticated writes must come from our own pages.
  // Stripe calls its webhook from outside, and proves who it is with a signature instead.
  if (pathname.startsWith("/api/") && pathname !== "/api/stripe/webhook" && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || new URL(origin).host !== host) {
      return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers } });

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (list) => {
            for (const { name, value } of list) request.cookies.set(name, value);
            headers.set("cookie", request.cookies.toString());
            response = NextResponse.next({ request: { headers } });
            for (const { name, value, options } of list) response.cookies.set(name, value, options);
          },
        },
      },
    );
    // Verifies the token and refreshes it when it is about to expire.
    const { data } = await supabase.auth.getClaims();
    const signedIn = Boolean(data?.claims);

    let target: string | null = null;
    if (!signedIn && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      target = `/login?next=${encodeURIComponent(pathname)}`;
    } else if (signedIn && (pathname === "/login" || pathname === "/signup")) {
      target = "/home";
    }
    if (target) {
      const redirect = NextResponse.redirect(new URL(target, request.url));
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|ico|webmanifest)$|sw\\.js$|robots\\.txt$|sitemap\\.xml$|\\.well-known/|offline\\.html$).*)"],
};
