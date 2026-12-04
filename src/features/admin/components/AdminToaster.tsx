"use client";

import { Toaster } from "@/components/ui/sonner";

import { useAdminTheme } from "./ThemeProvider";

/** The admin's toast host: the toasts follow the admin theme (Light, Dark, or the computer's). */
export function AdminToaster() {
  const { theme } = useAdminTheme();
  return <Toaster position="bottom-right" theme={theme} />;
}
