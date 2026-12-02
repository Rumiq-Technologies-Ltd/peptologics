import type { Metadata } from "next";

import { DiscountsTable } from "@/features/admin/discounts/components/DiscountsTable";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Discounts" };

/** Owner only (D48). An Editor never reaches this page: they see the "Only the Owner" page. */
export default async function AdminDiscountsPage() {
  await requireAdmin({ role: "owner" });
  const discounts = await getDiscountAdmin().list();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-ink-950 text-2xl font-bold">Discounts</h1>
        <p className="text-ink-700 mt-2 text-sm">
          Discount codes and automatic discounts. One discount applies to each inquiry: the best
          automatic one, or the typed code if it is worth more. Turn a discount off instead of
          deleting it.
        </p>
      </div>
      <DiscountsTable discounts={discounts} />
    </div>
  );
}
