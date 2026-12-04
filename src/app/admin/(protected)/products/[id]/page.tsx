import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProductForm } from "@/features/admin/products/components/ProductForm";
import { getProductAdmin } from "@/features/admin/products/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  const session = await requireAdmin({ role: "editor" });

  const { id } = await props.params;
  const { saved } = await props.searchParams;
  const { products, images } = getProductAdmin();
  const product = await products.get(id);

  if (!product) notFound();

  return (
    <AdminPage width="form">
      <ProductForm
        product={product}
        defaultSortOrder={product.sortOrder}
        uploadEnabled={images !== null}
        role={session.role}
        initialNotice={saved === "1" ? "Product added." : undefined}
      />
    </AdminPage>
  );
}
