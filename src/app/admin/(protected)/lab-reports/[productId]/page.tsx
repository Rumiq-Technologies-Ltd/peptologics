import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ProductReportsManager } from "@/features/admin/lab-reports/components/ProductReportsManager";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Product lab reports" };

export default async function AdminProductLabReportsPage(
  props: PageProps<"/admin/lab-reports/[productId]">,
) {
  await requireAdmin({ role: "owner" });

  const { productId } = await props.params;
  if (!z.uuid().safeParse(productId).success) notFound();

  const { reports, files } = getCoaAdmin();
  const detail = await reports.getDetail(productId);
  if (!detail) notFound();

  return (
    <div className="mx-auto max-w-4xl">
      <ProductReportsManager detail={detail} uploadEnabled={files !== null} />
    </div>
  );
}
