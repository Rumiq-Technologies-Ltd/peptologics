import type { Metadata } from "next";

import { ComplianceForm } from "@/features/admin/settings/components/ComplianceForm";
import { PauseForm } from "@/features/admin/settings/components/PauseForm";
import { RecipientsForm } from "@/features/admin/settings/components/RecipientsForm";
import { StoreDetailsForm } from "@/features/admin/settings/components/StoreDetailsForm";
import { getSettingsAdmin } from "@/features/admin/settings/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

export const metadata: Metadata = { title: "Settings" };

/** Owner only (D50). An Editor never reaches this page: they see the "Only the Owner" page. */
export default async function AdminSettingsPage() {
  await requireAdmin({ role: "owner" });
  const overview = await getSettingsAdmin().getOverview();

  return (
    <AdminPage width="form" className="space-y-8">
      <PageHeader
        title="Settings"
        description="Basic settings for the site. Each section saves on its own, is live at once and refreshes on the public pages within about a minute. Every change is recorded in Activity."
        className="mb-0"
      />

      <StoreDetailsForm group={overview.store} fallbackEmail={overview.fallback.contactEmail} />
      <RecipientsForm
        group={overview.recipients}
        fallbackRecipients={overview.fallback.recipients}
        emailOn={overview.emailOn}
      />
      <PauseForm group={overview.pause} />
      <ComplianceForm group={overview.compliance} />
    </AdminPage>
  );
}
