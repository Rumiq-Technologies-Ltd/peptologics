import {
  ActivityIcon,
  FlaskConicalIcon,
  FileTextIcon,
  HomeIcon,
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
 * The admin sidebar, in display order (D35). Items whose phase is not built show as
 * "Coming soon" and are disabled; each phase flips its own item to `available`.
 * `minRole` only hides an item: the server still checks the role on every page.
 */
export interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  available: boolean;
  minRole: AdminRole;
}

export const ADMIN_NAV: readonly AdminNavItem[] = [
  { label: "Home", href: ADMIN_PATHS.home, icon: HomeIcon, available: true, minRole: "editor" },
  {
    label: "Products",
    href: "/admin/products",
    icon: PackageIcon,
    available: true,
    minRole: "editor",
  },
  {
    label: "Orders",
    href: "/admin/orders",
    icon: ShoppingBagIcon,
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
  {
    label: "Content",
    href: "/admin/content",
    icon: FileTextIcon,
    available: true,
    minRole: "editor",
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
    label: "Staff",
    href: "/admin/staff",
    icon: ShieldCheckIcon,
    available: true,
    // Owner only and hidden from Editors completely (D47).
    minRole: "owner",
  },
  {
    label: "Discounts",
    href: "/admin/discounts",
    icon: TagIcon,
    available: true,
    // Owner only and hidden from Editors (D48).
    minRole: "owner",
  },
  {
    label: "Customers",
    href: "/admin/customers",
    icon: UsersIcon,
    available: false,
    minRole: "editor",
  },
  {
    label: "Settings",
    href: "/admin/settings",
    icon: SettingsIcon,
    available: false,
    minRole: "owner",
  },
];
