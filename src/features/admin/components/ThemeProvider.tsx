"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { adminThemeCookie, themeAttributes, type AdminTheme } from "@/lib/admin/theme";

interface ThemeContextValue {
  theme: AdminTheme;
  setTheme: (theme: AdminTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => undefined,
});

export function useAdminTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Holds the admin theme the server rendered. Changing it updates `<html>` at once (the dark tokens
 * are CSS keyed on that class and attribute) and writes the cookie, so a reload or the next visit
 * renders the same theme on the server. No reload, no script.
 */
export function ThemeProvider({ initial, children }: { initial: AdminTheme; children: ReactNode }) {
  const [theme, setThemeState] = useState<AdminTheme>(initial);

  const setTheme = useCallback((next: AdminTheme): void => {
    setThemeState(next);
    const { className, dataTheme } = themeAttributes(next);
    const root = document.documentElement;
    root.classList.toggle("dark", className === "dark");
    root.dataset.theme = dataTheme;
    try {
      document.cookie = adminThemeCookie(next, window.location.protocol === "https:");
    } catch {
      // Cookies blocked: the choice still applies until the page is reloaded.
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
