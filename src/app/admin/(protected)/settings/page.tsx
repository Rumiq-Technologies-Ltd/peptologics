import type { Metadata } from "next";

import { PageEnter } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { StoreDetailsForm } from "@/features/admin/settings/components/StoreDetailsForm";
import { getSettingsAdmin } from "@/features/admin/settings/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Settings: General" };

/** Owner only (D50). General: the store details. An Editor sees the "Only the Owner" page. */
export default async function AdminSettingsPage() {
  await requireAdmin({ role: "owner" });
  const overview = await getSettingsAdmin().getOverview();

  return (
    <PageEnter>
      <PageHeader
        title="General"
        description="What visitors see in the footer, on the contact page and in emails. A save is live at once and refreshes on the public pages within about a minute. Every change is recorded in Activity."
      />
      <StoreDetailsForm group={overview.store} fallbackEmail={overview.fallback.contactEmail} />
    </PageEnter>
  );
}
