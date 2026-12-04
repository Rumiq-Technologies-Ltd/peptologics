import Link from "next/link";
import {
  FilePenLineIcon,
  FlaskConicalIcon,
  PackagePlusIcon,
  TagIcon,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import type { AdminRole } from "@/lib/admin/roles";

interface QuickAction {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Hidden from roles below this one; the server still checks each page. */
  ownerOnly: boolean;
}

const ACTIONS: readonly QuickAction[] = [
  { label: "Add product", href: "/admin/products/new", icon: PackagePlusIcon, ownerOnly: false },
  { label: "Add lab report", href: "/admin/lab-reports", icon: FlaskConicalIcon, ownerOnly: true },
  { label: "Create discount", href: "/admin/discounts/new", icon: TagIcon, ownerOnly: true },
  {
    label: "Edit website content",
    href: "/admin/content",
    icon: FilePenLineIcon,
    ownerOnly: false,
  },
];

export function QuickActions({ role }: { role: AdminRole }) {
  const actions = ACTIONS.filter((action) => !action.ownerOnly || role === "owner");

  return (
    <section aria-labelledby="quick-actions" className="space-y-3">
      <h2 id="quick-actions" className="admin-section-title">
        Quick actions
      </h2>
      <Card>
        <CardContent className="p-2 sm:p-2">
          <ul>
            {actions.map(({ label, href, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="text-ink-950 hover:bg-brand-50 hover:text-brand-800 focus-visible:ring-ring flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-[3px]"
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
