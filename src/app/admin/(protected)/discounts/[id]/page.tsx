import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DiscountForm } from "@/features/admin/discounts/components/DiscountForm";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { targetWarnings } from "@/features/discounts/utils/evaluate";
import { loadCatalogForDiscounts } from "@/features/admin/discounts/services/catalogChoices.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Edit discount" };

export default async function EditDiscountPage(props: PageProps<"/admin/discounts/[id]">) {
  await requireAdmin({ role: "owner" });

  const { id } = await props.params;
  const { saved } = await props.searchParams;
  const [discount, catalog] = await Promise.all([
    getDiscountAdmin().get(id),
    loadCatalogForDiscounts(),
  ]);

  if (!discount) notFound();

  return (
    <AdminPage width="form">
      <DiscountForm
        discount={discount}
        catalog={catalog.choices}
        warnings={
          discount.kind === "products" ? targetWarnings(discount.targets, catalog.refs) : []
        }
        nowIso={new Date().toISOString()}
        initialNotice={saved === "1" ? "Discount created." : undefined}
      />
    </AdminPage>
  );
}
