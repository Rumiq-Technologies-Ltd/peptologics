import type { Metadata } from "next";

import { PageEnter } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { RecipientsForm } from "@/features/admin/settings/components/RecipientsForm";
import { getSettingsAdmin } from "@/features/admin/settings/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Settings: Notifications" };

/** Owner only (D50). Notifications: who is emailed about new inquiries and messages. */
export default async function AdminSettingsNotificationsPage() {
  await requireAdmin({ role: "owner" });
  const overview = await getSettingsAdmin().getOverview();

  return (
    <PageEnter>
      <PageHeader
        title="Notifications"
        description="Who is emailed when someone sends an inquiry or a contact message. A new list is saved only after a test email to it was accepted."
      />
      <RecipientsForm
        group={overview.recipients}
        fallbackRecipients={overview.fallback.recipients}
        emailOn={overview.emailOn}
      />
    </PageEnter>
  );
}
