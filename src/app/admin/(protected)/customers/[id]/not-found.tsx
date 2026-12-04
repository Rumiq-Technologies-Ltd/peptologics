import Link from "next/link";
import { SearchXIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

export default function CustomerNotFound() {
  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={SearchXIcon}
          titleAs="h1"
          title="Customer not found"
          description="There is no customer with that address. They may have been erased, or the link may be wrong."
          action={
            <Link href="/admin/customers" className={buttonVariants()}>
              Back to customers
            </Link>
          }
        />
      </Card>
    </AdminPage>
  );
}
