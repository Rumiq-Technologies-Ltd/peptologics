import type { Metadata } from "next";

import { InviteStaffForm } from "@/features/admin/staff/components/InviteStaffForm";
import { StaffTable } from "@/features/admin/staff/components/StaffTable";
import { getStaffService } from "@/features/admin/staff/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

export const metadata: Metadata = { title: "Staff" };

/** Owner only (D47). An Editor never reaches this page: they see the "Only the Owner" page. */
export default async function AdminStaffPage() {
  const session = await requireAdmin({ role: "owner" });
  const service = getStaffService();
  const result = service ? await service.list({ sub: session.sub }) : null;

  return (
    <AdminPage width="list" className="space-y-8">
      <PageHeader
        title="Staff"
        description="Invite people, change their role, or turn them off. A role change or turn-off signs the person out everywhere and takes effect within 30 minutes."
        className="mb-0"
      />

      {!result ? (
        <p role="alert" className="text-ink-700 text-sm">
          Staff management is not set up in this environment.
        </p>
      ) : (
        <>
          <InviteStaffForm />
          {result.success ? (
            <StaffTable members={result.data} />
          ) : (
            <p
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            >
              {result.message}
            </p>
          )}
        </>
      )}
    </AdminPage>
  );
}
