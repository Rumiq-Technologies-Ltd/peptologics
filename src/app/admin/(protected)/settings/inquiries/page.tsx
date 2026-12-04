import type { Metadata } from "next";

import { PageEnter } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { PauseForm } from "@/features/admin/settings/components/PauseForm";
import { getSettingsAdmin } from "@/features/admin/settings/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Settings: Inquiries" };

/** Owner only (D50). Inquiries: pause the inquiry and contact forms. */
export default async function AdminSettingsInquiriesPage() {
  await requireAdmin({ role: "owner" });
  const overview = await getSettingsAdmin().getOverview();

  return (
    <PageEnter>
      <PageHeader
        title="Inquiries"
        description="Switch inquiries off for a holiday or when nobody can answer. The rest of the site keeps working."
      />
      <PauseForm group={overview.pause} />
    </PageEnter>
  );
}
