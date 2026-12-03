import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { UiKitComponents } from "@/features/admin/ui-kit/UiKitComponents";
import { UiKitPrimitives } from "@/features/admin/ui-kit/UiKitPrimitives";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { uiKitEnabled } from "@/lib/admin/uiKit";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "UI kit" };

/**
 * Owner-only review page for the admin design system. A 404 on production, and not in the
 * sidebar. Nothing here reads or writes real data.
 */
export default async function AdminUiKitPage() {
  if (!uiKitEnabled(env.APP_ENV)) notFound();
  await requireAdmin({ role: "owner" });

  return (
    <AdminPage width="list" className="space-y-10">
      <PageHeader
        title="UI kit"
        description="Every admin primitive and shared component with its states. For review on staging; not available on the live site."
        className="mb-0"
      />
      <UiKitPrimitives />
      <UiKitComponents />
    </AdminPage>
  );
}
