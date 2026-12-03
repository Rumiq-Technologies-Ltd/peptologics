import type { Metadata } from "next";

import { CustomersTable } from "@/features/admin/customers/components/CustomersTable";
import { getCustomerAdmin } from "@/features/admin/customers/services/container.server";
import { parseCustomerQuery } from "@/features/admin/customers/utils/customerList";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Customers" };

/** Owner and Editor see the list. Export is Owner only and shown only to the Owner. */
export default async function AdminCustomersPage(props: PageProps<"/admin/customers">) {
  const session = await requireAdmin({ role: "editor" });

  const query = parseCustomerQuery(await props.searchParams);
  const { customers, tags } = await getCustomerAdmin().list(query);

  return (
    <AdminPage width="list">
      <CustomersTable
        customers={customers}
        tags={tags}
        query={query}
        canExport={session.role === "owner"}
      />
    </AdminPage>
  );
}
