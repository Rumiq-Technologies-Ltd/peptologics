import type { Metadata } from "next";

import { LabReportsList } from "@/features/admin/lab-reports/components/LabReportsList";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import { parseCoaTab } from "@/features/admin/lab-reports/utils/coaProductList";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Lab reports" };

/** Lab reports are Owner only (D42): an Editor is sent to "No access", like any Owner-only page. */
export default async function AdminLabReportsPage(props: PageProps<"/admin/lab-reports">) {
  await requireAdmin({ role: "owner" });

  const query = await props.searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const summaries = await getCoaAdmin().reports.listProducts();

  return (
    <AdminPage width="list">
      <LabReportsList
        summaries={summaries}
        tab={parseCoaTab(first(query.filter))}
        search={(first(query.q) ?? "").slice(0, 100)}
      />
    </AdminPage>
  );
}
