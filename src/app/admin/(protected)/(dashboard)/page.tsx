import type { Metadata } from "next";

import { getActivityService } from "@/features/admin/activity/services/container.server";
import { getCustomerAdmin } from "@/features/admin/customers/services/container.server";
import { DashboardView } from "@/features/admin/dashboard/components/DashboardView";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import { getOrderAdmin } from "@/features/admin/orders/services/container.server";
import { getProductAdmin } from "@/features/admin/products/services/container.server";
import { getAdminPause } from "@/features/admin/services/adminPause.server";
import { loadHomeSummary } from "@/features/admin/services/homeSummary.service";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { logger } from "@/lib/logger";

export const metadata: Metadata = { title: "Dashboard" };

/** Active products with no lab report, or null when the count is unavailable. */
async function productsWithoutCoaCount(): Promise<number | null> {
  try {
    return await getCoaAdmin().reports.countProductsWithoutCoa();
  } catch (error) {
    logger.error("admin_home_coa_count_failed", { error });
    return null;
  }
}

export default async function AdminHomePage() {
  const session = await requireAdmin({ role: "editor" });
  const isOwner = session.role === "owner";

  const orders = getOrderAdmin();
  const [summary, withoutCoa, pause] = await Promise.all([
    loadHomeSummary(
      {
        listRecentOrders: (months) => orders.listRecent(months),
        countNewInquiries: () => orders.countNew(),
        listProductStatuses: () => getProductAdmin().products.list(),
        activity: getActivityService(),
        summarizeCustomers: () => getCustomerAdmin().summarize(),
        countActiveDiscounts: async () =>
          (await getDiscountAdmin().list()).filter((discount) => discount.status === "active")
            .length,
      },
      session.role,
    ),
    // Lab reports are Owner only (D42): an Editor's page never reads them.
    isOwner ? productsWithoutCoaCount() : Promise.resolve(null),
    // Read once per request: the layout's banner uses the same cached read.
    getAdminPause(),
  ]);

  return (
    <DashboardView
      role={session.role}
      summary={summary}
      withoutLabReport={withoutCoa}
      pause={pause}
    />
  );
}
