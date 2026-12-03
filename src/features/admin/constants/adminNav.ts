import {
  ActivityIcon,
  FlaskConicalIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  PackageIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  TagIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import { ADMIN_PATHS } from "@/lib/admin/paths";
import type { AdminRole } from "@/lib/admin/roles";

/**
 * The admin sidebar (D35, D51). Items whose phase is not built show as "Coming soon" and are
 * disabled; each phase flips its own item to `available`. `minRole` only hides an item: the
 * server still checks the role on every page.
 */
export interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  available: boolean;
  minRole: AdminRole;
}

export interface AdminNavGroup {
  /** Null for the ungrouped top item (Dashboard). */
  label: string | null;
  items: readonly AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    label: null,
    items: [
      {
        label: "Dashboard",
        href: ADMIN_PATHS.home,
        icon: LayoutDashboardIcon,
        available: true,
        minRole: "editor",
      },
    ],
  },
  {
    label: "Sales",
    items: [
      {
        label: "Orders",
        href: "/admin/orders",
        icon: ShoppingBagIcon,
        available: true,
        minRole: "editor",
      },
      {
        label: "Customers",
        href: "/admin/customers",
        icon: UsersIcon,
        available: true,
        minRole: "editor",
      },
      {
        label: "Discounts",
        href: "/admin/discounts",
        icon: TagIcon,
        available: true,
        // Owner only and hidden from Editors (D48).
        minRole: "owner",
      },
    ],
  },
  {
    label: "Catalog",
    items: [
      {
        label: "Products",
        href: "/admin/products",
        icon: PackageIcon,
        available: true,
        minRole: "editor",
      },
      {
        label: "Lab reports",
        href: "/admin/lab-reports",
        icon: FlaskConicalIcon,
        available: true,
        // Lab reports are an Owner-only area (D42).
        minRole: "owner",
      },
    ],
  },
  {
    label: "Website",
    items: [
      {
        label: "Content",
        href: "/admin/content",
        icon: FileTextIcon,
        available: true,
        minRole: "editor",
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        label: "Staff",
        href: "/admin/staff",
        icon: ShieldCheckIcon,
        available: true,
        // Owner only and hidden from Editors completely (D47).
        minRole: "owner",
      },
      {
        label: "Activity",
        href: "/admin/activity",
        icon: ActivityIcon,
        available: true,
        // Owner only (D47).
        minRole: "owner",
      },
      {
        label: "Settings",
        href: "/admin/settings",
        icon: SettingsIcon,
        available: true,
        minRole: "owner",
      },
    ],
  },
];

const ALL_ITEMS: readonly AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

/** Whether `pathname` is on `href`'s page or below it. `/admin` matches only itself. */
export function isNavItemActive(href: string, pathname: string): boolean {
  if (href === ADMIN_PATHS.home) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The section name for the top bar, from the path alone: "Orders", "Dashboard"… */
export function sectionTitleForPath(pathname: string): string {
  const match = ALL_ITEMS.find((item) => isNavItemActive(item.href, pathname));
  if (match) return match.label;
  if (pathname.startsWith("/admin/ui-kit")) return "UI kit";
  return "Admin";
}
