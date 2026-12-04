import type { Metadata } from "next";

import { AdminPage } from "@/features/admin/components/AdminPage";
import { ProductsList } from "@/features/admin/products/components/ProductsList";
import { getProductAdmin } from "@/features/admin/products/services/container.server";
import { parseProductQuery } from "@/features/admin/products/utils/productList";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Products" };

export default async function AdminProductsPage(props: PageProps<"/admin/products">) {
  const session = await requireAdmin({ role: "editor" });

  const filters = parseProductQuery(await props.searchParams);
  const products = await getProductAdmin().products.list();

  return (
    <AdminPage width="list">
      <ProductsList products={products} filters={filters} role={session.role} />
    </AdminPage>
  );
}
