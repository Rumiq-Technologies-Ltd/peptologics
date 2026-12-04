import Link from "next/link";
import { SearchXIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

export default function ProductLabReportsNotFound() {
  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={SearchXIcon}
          titleAs="h1"
          title="Product not found"
          description="There is no product with that address. Find it in the list of lab reports."
          action={
            <Link href="/admin/lab-reports" className={buttonVariants()}>
              Back to lab reports
            </Link>
          }
        />
      </Card>
    </AdminPage>
  );
}
