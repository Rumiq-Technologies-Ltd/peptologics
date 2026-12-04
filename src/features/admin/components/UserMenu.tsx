"use client";

import { LogOutIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ADMIN_PATHS } from "@/lib/admin/paths";
import type { AdminRole } from "@/lib/admin/roles";
import { ADMIN_THEMES, ADMIN_THEME_LABELS, parseAdminTheme } from "@/lib/admin/theme";

import { useAdminTheme } from "./ThemeProvider";

const ROLE_INFO: Record<AdminRole, { label: string; explanation: string }> = {
  owner: {
    label: "Owner",
    explanation: "Full access, including staff, settings and legal text.",
  },
  editor: {
    label: "Editor",
    explanation: "Products, orders, customers and website content.",
  },
};

/** Two letters from the part of the email before the "@": "fasih.shaukat" gives "FS". */
export function initialsFromEmail(email: string): string {
  const parts =
    email
      .split("@")[0]
      ?.split(/[._-]+/)
      .filter(Boolean) ?? [];
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** The person's avatar button; opens who they are, what their role allows, and Sign out. */
export function UserMenu({ email, role }: { email: string; role: AdminRole }) {
  const info = ROLE_INFO[role];
  const { theme, setTheme } = useAdminTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="bg-brand-50 text-brand-800 focus-visible:ring-ring flex size-9 items-center justify-center rounded-full text-xs font-semibold outline-none focus-visible:ring-[3px]"
      >
        {initialsFromEmail(email)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="space-y-1 font-normal">
          <span className="text-ink-950 block truncate font-medium" title={email}>
            {email}
          </span>
          <span className="text-ink-600 block text-xs">
            <strong className="text-ink-950">{info.label}</strong>. {info.explanation}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-ink-600 pb-0 text-xs font-medium">
          Theme
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(parseAdminTheme(value))}
          aria-label="Theme"
        >
          {ADMIN_THEMES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {ADMIN_THEME_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          {/* A plain link, not next/link: sign-out is a full navigation through Cognito. */}
          <a href={ADMIN_PATHS.signOut}>
            <LogOutIcon aria-hidden="true" />
            Sign out
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
