import type { Metadata } from "next";

import { Alert } from "@/components/ui/alert";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { InviteStaffDialog } from "@/features/admin/staff/components/InviteStaffDialog";
import { StaffTable } from "@/features/admin/staff/components/StaffTable";
import { getStaffService } from "@/features/admin/staff/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Staff" };

/** Owner only (D47). An Editor never reaches this page: they see the "Only the Owner" page. */
export default async function AdminStaffPage() {
  const session = await requireAdmin({ role: "owner" });
  const service = getStaffService();
  const result = service ? await service.list({ sub: session.sub }) : null;

  return (
    <AdminPage width="list">
      <PageHeader
        title="Staff"
        description="Invite people, change their role, or turn them off. A role change or turn-off signs the person out everywhere and takes effect within 30 minutes."
        actions={service ? <InviteStaffDialog /> : undefined}
      />

      {!result ? (
        <Alert tone="info" role="alert">
          Staff management is not set up in this environment.
        </Alert>
      ) : result.success ? (
        <StaffTable members={result.data} />
      ) : (
        <Alert tone="danger" role="alert">
          {result.message}
        </Alert>
      )}
    </AdminPage>
  );
}
