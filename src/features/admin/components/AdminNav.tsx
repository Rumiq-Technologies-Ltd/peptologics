"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";

import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";
import { cn } from "@/utils/cn";

import { ADMIN_NAV_GROUPS, isNavItemActive, type AdminNavItem } from "../constants/adminNav";

interface AdminNavProps {
  role: AdminRole;
  /** Called after a link is chosen, so the mobile drawer can close. */
  onNavigate?: () => void;
}

const ROW =
  "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand-600";

function NavRow({
  item,
  pathname,
  onNavigate,
}: {
  item: AdminNavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const isActive = isNavItemActive(item.href, pathname);
  const content = (
    <>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span>{item.label}</span>
      {!item.available && (
        <span className="text-ink-500 ml-auto text-xs font-normal whitespace-nowrap">
          Coming soon
        </span>
      )}
    </>
  );

  return (
    <li>
      {item.available ? (
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            ROW,
            isActive
              ? "bg-brand-800 text-white"
              : "text-ink-800 hover:bg-ink-50 hover:text-brand-800",
          )}
        >
          {content}
        </Link>
      ) : (
        // Not a link: a disabled item is not focusable and says why to a screen reader.
        <span aria-disabled="true" className={cn(ROW, "text-ink-500 cursor-not-allowed")}>
          {content}
        </span>
      )}
    </li>
  );
}

/**
 * The sidebar links for a role, in groups. Hiding is a courtesy; the server enforces the role.
 * A group with nothing visible for the role is left out with its label.
 */
export function AdminNav({ role, onNavigate }: AdminNavProps) {
  const pathname = usePathname();
  const baseId = useId();

  const groups = ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => roleSatisfies(role, item.minRole)),
  })).filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Admin" className="flex flex-col gap-5">
      {groups.map((group, index) => {
        const labelId = `${baseId}-group-${index}`;
        return (
          <div
            key={group.label ?? "top"}
            role="group"
            aria-labelledby={group.label ? labelId : undefined}
          >
            {group.label ? (
              <p
                id={labelId}
                className="text-ink-500 mb-1 px-3 text-[0.6875rem] font-semibold tracking-wider uppercase"
              >
                {group.label}
              </p>
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <NavRow key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
