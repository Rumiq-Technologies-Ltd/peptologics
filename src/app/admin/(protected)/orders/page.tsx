import type { Metadata } from "next";

import { OrdersList } from "@/features/admin/orders/components/OrdersList";
import { getOrderAdmin } from "@/features/admin/orders/services/container.server";
import { parseMonths, parseStatusFilter } from "@/features/admin/orders/utils/orderList";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Orders" };

/** One value from the address bar, whether it came once or repeated. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  await requireAdmin({ role: "editor" });

  const params = await props.searchParams;
  const query = {
    months: parseMonths(first(params.months)),
    status: parseStatusFilter(first(params.status)),
    search: (first(params.q) ?? "").slice(0, 100),
    showHidden: first(params.hidden) === "1",
  };
  const orders = await getOrderAdmin().listRecent(query.months);

  return (
    <AdminPage width="list">
      <OrdersList orders={orders} query={query} />
    </AdminPage>
  );
}
