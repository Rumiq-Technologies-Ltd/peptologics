import Link from "next/link";
import { SearchXIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

export default function OrderNotFound() {
  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={SearchXIcon}
          titleAs="h1"
          title="Order not found"
          description="There is no order with that number. Check the number, or find it in the list."
          action={
            <Link href="/admin/orders" className={buttonVariants()}>
              Back to orders
            </Link>
          }
        />
      </Card>
    </AdminPage>
  );
}
