import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DiscountForm } from "@/features/admin/discounts/components/DiscountForm";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { loadCatalogChoices } from "@/features/admin/discounts/services/catalogChoices.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Edit discount" };

export default async function EditDiscountPage(props: PageProps<"/admin/discounts/[id]">) {
  await requireAdmin({ role: "owner" });

  const { id } = await props.params;
  const { saved } = await props.searchParams;
  const [discount, catalog] = await Promise.all([getDiscountAdmin().get(id), loadCatalogChoices()]);

  if (!discount) notFound();

  return (
    <div className="mx-auto max-w-6xl">
      {saved === "1" ? (
        <p role="status" className="mb-4 text-sm text-emerald-800">
          Discount created.
        </p>
      ) : null}
      <DiscountForm discount={discount} catalog={catalog} nowIso={new Date().toISOString()} />
    </div>
  );
}
