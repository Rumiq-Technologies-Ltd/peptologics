import { ADMIN_NAV_GROUPS } from "@/features/admin/constants/adminNav";
import { SETTINGS_NAV } from "@/features/admin/settings/constants/settingsNav";
import type { AdminRole } from "@/lib/admin/roles";
import { ADMIN_THEMES, ADMIN_THEME_LABELS, type AdminTheme } from "@/lib/admin/theme";
import { roleSatisfies } from "@/lib/admin/roles";

/**
 * The palette's commands: where to go and what to start. Built from the sidebar's and Settings'
 * own data, so the names match the menus. `minRole` only hides a command from someone who could
 * not use it; the server checks the role on every page regardless.
 */
export interface CommandEntry {
  id: string;
  label: string;
  group: "Go to" | "Actions";
  href: string;
  external?: boolean;
  /** Set for the theme commands: running one switches the theme instead of opening a page. */
  setTheme?: AdminTheme;
  /** Extra words that find it ("new", "create"). */
  keywords: string[];
  minRole: AdminRole;
}

const ACTIONS: readonly CommandEntry[] = [
  {
    id: "add-product",
    label: "Add product",
    group: "Actions",
    href: "/admin/products/new",
    keywords: ["new", "create"],
    minRole: "editor",
  },
  {
    id: "edit-content",
    label: "Edit website content",
    group: "Actions",
    href: "/admin/content",
    keywords: ["words", "text", "pages"],
    minRole: "editor",
  },
  {
    id: "create-discount",
    label: "Create discount",
    group: "Actions",
    href: "/admin/discounts/new",
    keywords: ["new", "code", "add"],
    minRole: "owner",
  },
  {
    id: "add-lab-report",
    label: "Add lab report",
    group: "Actions",
    href: "/admin/lab-reports",
    keywords: ["coa", "certificate", "new"],
    minRole: "owner",
  },
  {
    id: "invite-staff",
    label: "Invite staff",
    group: "Actions",
    href: "/admin/staff",
    keywords: ["user", "person", "new"],
    minRole: "owner",
  },
  {
    id: "view-site",
    label: "View site",
    group: "Actions",
    href: "/",
    external: true,
    keywords: ["public", "website"],
    minRole: "editor",
  },
];

/** "Theme: Light / Dark / Follow my computer". Any signed-in person may use them. */
const THEME_ACTIONS: readonly CommandEntry[] = ADMIN_THEMES.map((theme) => ({
  id: `theme-${theme}`,
  label: `Theme: ${ADMIN_THEME_LABELS[theme]}`,
  group: "Actions" as const,
  href: "",
  setTheme: theme,
  keywords: ["dark", "light", "mode", "appearance", "colour", "color", "system"],
  minRole: "editor" as const,
}));

/** Every command the role may use, in display order. */
export function commandsFor(role: AdminRole): CommandEntry[] {
  const pages: CommandEntry[] = ADMIN_NAV_GROUPS.flatMap((group) => group.items)
    .filter((item) => item.available)
    .map((item) => ({
      id: `go-${item.href}`,
      label: item.label,
      group: "Go to" as const,
      href: item.href,
      keywords: [],
      minRole: item.minRole,
    }));

  const settings: CommandEntry[] = SETTINGS_NAV.filter((item) => item.id !== "store").map(
    (item) => ({
      id: `go-${item.href}`,
      label: `Settings › ${item.label}`,
      group: "Go to" as const,
      href: item.href,
      keywords: ["settings", item.group.toLowerCase()],
      minRole: "owner" as const,
    }),
  );

  return [...pages, ...settings, ...ACTIONS, ...THEME_ACTIONS].filter((entry) =>
    roleSatisfies(role, entry.minRole),
  );
}

/** The commands that match what was typed. An empty query shows them all. */
export function filterCommands(commands: readonly CommandEntry[], query: string): CommandEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...commands];
  return commands.filter((entry) =>
    [entry.label, ...entry.keywords].some((field) => field.toLowerCase().includes(needle)),
  );
}
