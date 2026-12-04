import type { Metadata } from "next";

import { PageEnter } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { ComplianceForm } from "@/features/admin/settings/components/ComplianceForm";
import { getSettingsAdmin } from "@/features/admin/settings/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Settings: Compliance" };

/** Owner only (D50). Compliance: the minimum age and the research-use reminder. */
export default async function AdminSettingsCompliancePage() {
  await requireAdmin({ role: "owner" });
  const overview = await getSettingsAdmin().getOverview();

  return (
    <PageEnter>
      <PageHeader
        title="Compliance"
        description="The age gate and the research-use reminder. A change is a compliance decision, so you review what it affects before it is saved."
      />
      <ComplianceForm group={overview.compliance} />
    </PageEnter>
  );
}
