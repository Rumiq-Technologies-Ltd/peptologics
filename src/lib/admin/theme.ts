/**
 * The admin's colour theme: Light, Dark, or Follow my computer.
 *
 * The choice lives in a cookie so the server can render the right `<html>` on the first byte (no
 * flash, no script). It holds no personal data and is read only under `/admin`. The public site
 * has no theme and never reads it.
 */
export const ADMIN_THEMES = ["light", "dark", "system"] as const;
export type AdminTheme = (typeof ADMIN_THEMES)[number];

export const DEFAULT_ADMIN_THEME: AdminTheme = "light";
export const ADMIN_THEME_COOKIE = "admin_theme";
export const ADMIN_THEME_COOKIE_PATH = "/admin";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export const ADMIN_THEME_LABELS: Record<AdminTheme, string> = {
  light: "Light",
  dark: "Dark",
  system: "Follow my computer",
};

/** A stored value, or the default when it is missing or not one of the three. */
export function parseAdminTheme(value: string | null | undefined): AdminTheme {
  return ADMIN_THEMES.find((theme) => theme === value) ?? DEFAULT_ADMIN_THEME;
}

/** The `Set-Cookie`-style string for the choice (used from the browser: `document.cookie`). */
export function adminThemeCookie(theme: AdminTheme, secure: boolean): string {
  return [
    `${ADMIN_THEME_COOKIE}=${theme}`,
    `Path=${ADMIN_THEME_COOKIE_PATH}`,
    `Max-Age=${ONE_YEAR_SECONDS}`,
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

/** What `<html>` carries for a theme: the class the dark tokens hang on, and the raw choice. */
export function themeAttributes(theme: AdminTheme): { className: string; dataTheme: AdminTheme } {
  return { className: theme === "dark" ? "dark" : "", dataTheme: theme };
}
