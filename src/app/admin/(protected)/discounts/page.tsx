import type { Metadata } from "next";

import { AdminPage } from "@/features/admin/components/AdminPage";
import { DiscountsList } from "@/features/admin/discounts/components/DiscountsList";
import { loadCatalogForDiscounts } from "@/features/admin/discounts/services/catalogChoices.server";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import {
  parseDiscountMethod,
  parseDiscountStatus,
} from "@/features/admin/discounts/utils/discountList";
import { targetWarnings } from "@/features/discounts/utils/evaluate";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Discounts" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Owner only (D48). An Editor never reaches this page: they see the "Only the Owner" page. */
export default async function AdminDiscountsPage(props: PageProps<"/admin/discounts">) {
  await requireAdmin({ role: "owner" });
  const params = await props.searchParams;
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
      <DiscountsList
        discounts={discounts}
        warnings={warnings}
        filters={{
          status: parseDiscountStatus(first(params.status)),
          method: parseDiscountMethod(first(params.method)),
          search: (first(params.q) ?? "").slice(0, 100),
        }}
      />
    </AdminPage>
  );
}
