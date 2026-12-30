/** Only ever redirect to a path on this site. */
export function safeNext(value: string | null | undefined, fallback = "/chat") {
  // Browsers drop tabs and newlines and read "\" as "/", so "/<tab>/evil.com" would leave the site.
  if (!value || !/^\/(?!\/)[^\\\s\p{Cc}]*$/u.test(value)) return fallback;
  return value;
}
