import type { Metadata } from "next";

import { LabReportsTable } from "@/features/admin/lab-reports/components/LabReportsTable";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Lab reports" };

/** Lab reports are Owner only (D42): an Editor is sent to "No access", like any Owner-only page. */
export default async function AdminLabReportsPage(props: PageProps<"/admin/lab-reports">) {
  await requireAdmin({ role: "owner" });

  const query = await props.searchParams;
  const filter = Array.isArray(query.filter) ? query.filter[0] : query.filter;
  const summaries = await getCoaAdmin().reports.listProducts();

  return (
    <AdminPage width="list">
      <LabReportsTable summaries={summaries} initialNoCoaOnly={filter === "none"} />
    </AdminPage>
  );
}
