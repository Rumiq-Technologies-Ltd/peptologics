import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { ADMIN_PATHS } from "@/lib/admin/paths";
import Link from "next/link";

export const metadata: Metadata = { title: "Owner only" };

/**
 * What an Editor sees on a page only the Owner may open (lab reports, legal text and compliance
 * notices, staff, activity). An Owner who lands here is sent home: nothing is refused to them.
 */
export default async function OwnerOnlyPage() {
  const session = await requireAdmin({ role: "editor" });
  if (session.role === "owner") redirect(ADMIN_PATHS.home);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-ink-950 text-2xl font-bold">Only the Owner can open this page</h1>
      <p className="text-ink-700 mt-3">
        Your account can work on products, orders and the marketing content. Ask the site owner if
        you need something on this page.
      </p>
      <Link href={ADMIN_PATHS.home} className={buttonVariants({ className: "mt-6" })}>
        Back to admin home
      </Link>
    </div>
  );
}
