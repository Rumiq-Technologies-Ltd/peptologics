import type { Metadata } from "next";

import { ProductsTable } from "@/features/admin/products/components/ProductsTable";
import { getProductAdmin } from "@/features/admin/products/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Products" };

export default async function AdminProductsPage() {
  await requireAdmin({ role: "editor" });

  const list = await getProductAdmin().products.list();

  return (
    <AdminPage width="list">
      <ProductsTable products={list} />
    </AdminPage>
  );
}
