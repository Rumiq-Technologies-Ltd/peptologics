import type { SettingsGroupId } from "@/features/settings/constants/registry";

/**
 * The Settings sub-pages (D51). One page per group, each its own address. General keeps the
 * address `/admin/settings` that every earlier link already uses; `/admin/settings/general`
 * redirects to it.
 */
export interface SettingsNavItem {
  id: SettingsGroupId;
  label: string;
  /** The group's name in the code and the audit log. */
  group: string;
  href: string;
  description: string;
}

export const SETTINGS_NAV: readonly SettingsNavItem[] = [
  {
    id: "store",
    label: "General",
    group: "Store details",
    href: "/admin/settings",
    description: "Contact email, phone, address and reply time shown on the site.",
  },
  {
    id: "recipients",
    label: "Notifications",
    group: "Email recipients",
    href: "/admin/settings/notifications",
    description: "Who receives the email for each new inquiry and contact message.",
  },
  {
    id: "pause",
    label: "Inquiries",
    group: "Pause inquiries",
    href: "/admin/settings/inquiries",
    description: "Stop new inquiries for a holiday, with a message visitors see.",
  },
  {
    id: "compliance",
    label: "Compliance",
    group: "Compliance",
    href: "/admin/settings/compliance",
    description: "The minimum age and how long a visitor's answer is remembered.",
  },
];

/** The sub-page that holds a settings group, for links from Activity and the dashboard. */
export function settingsHrefOf(group: string | null | undefined): string {
  return SETTINGS_NAV.find((item) => item.id === group)?.href ?? "/admin/settings";
}

/** Whether `pathname` is on `item`'s page. General also owns the old `/general` address. */
export function isSettingsItemActive(item: SettingsNavItem, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return item.id === "store"
    ? path === "/admin/settings" || path === "/admin/settings/general"
    : path === item.href;
}
