import type { Metadata } from "next";

import { DiscountsTable } from "@/features/admin/discounts/components/DiscountsTable";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { loadCatalogForDiscounts } from "@/features/admin/discounts/services/catalogChoices.server";
import { targetWarnings } from "@/features/discounts/utils/evaluate";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

export const metadata: Metadata = { title: "Discounts" };

/** Owner only (D48). An Editor never reaches this page: they see the "Only the Owner" page. */
export default async function AdminDiscountsPage() {
  await requireAdmin({ role: "owner" });
  const [discounts, catalog] = await Promise.all([
    getDiscountAdmin().list(),
    loadCatalogForDiscounts(),
  ]);

  // A chosen product that no active product matches any more: say so beside the discount.
  const warnings: Record<string, string[]> = {};
  for (const discount of discounts) {
    if (discount.kind !== "products") continue;
    const found = targetWarnings(discount.targets, catalog.refs);
    if (found.length > 0) warnings[discount.id] = found;
  }

  return (
    <AdminPage width="list">
      <PageHeader
        title="Discounts"
        description="Discount codes and automatic discounts. One discount applies to each inquiry: the best automatic one, or the typed code if it is worth more. Turn a discount off instead of deleting it."
      />
      <DiscountsTable discounts={discounts} warnings={warnings} />
    </AdminPage>
  );
}
