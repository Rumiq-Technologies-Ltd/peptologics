import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LockIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { ADMIN_PATHS } from "@/lib/admin/paths";

export const metadata: Metadata = { title: "Owner only" };

/**
 * What an Editor sees on a page only the Owner may open (lab reports, legal text and compliance
 * notices, staff, activity). An Owner who lands here is sent home: nothing is refused to them.
 */
export default async function OwnerOnlyPage() {
  const session = await requireAdmin({ role: "editor" });
  if (session.role === "owner") redirect(ADMIN_PATHS.home);

  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={LockIcon}
          titleAs="h1"
          title="Only the Owner can open this page"
          description="Your account is an Editor: it can work on products, orders, customers and the website content. Lab reports, discounts, staff, activity, settings, legal pages and compliance notices are for the Owner. Ask the site owner if you need something there."
          action={
            <Link href={ADMIN_PATHS.home} className={buttonVariants()}>
              Back to admin home
            </Link>
          }
        />
      </Card>
    </AdminPage>
  );
}
