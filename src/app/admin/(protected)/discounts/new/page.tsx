import type { Metadata } from "next";

import { DiscountForm } from "@/features/admin/discounts/components/DiscountForm";
import { loadCatalogChoices } from "@/features/admin/discounts/services/catalogChoices.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Create discount" };

export default async function NewDiscountPage() {
  await requireAdmin({ role: "owner" });
  const catalog = await loadCatalogChoices();

  return (
    <AdminPage width="form">
      <DiscountForm catalog={catalog} nowIso={new Date().toISOString()} />
    </AdminPage>
  );
}
