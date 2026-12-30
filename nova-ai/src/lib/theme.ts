export type Theme = "system" | "light" | "dark";
export const THEME_COOKIE = "theme";

/** Kept in a cookie so the server can send the right colours on the first paint. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}
export function parseTheme(value: string | undefined): Theme {
  return value === "light" || value === "system" ? value : "dark";
}
