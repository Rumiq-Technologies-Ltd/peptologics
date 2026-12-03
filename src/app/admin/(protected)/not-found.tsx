import Link from "next/link";
import { SearchXIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

export default function ProtectedAdminNotFound() {
  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={SearchXIcon}
          titleAs="h1"
          title="Page not found"
          description="There is no admin page at this address. Check the address, or pick a page from the menu."
          action={
            <Link href="/admin" className={buttonVariants()}>
              Back to admin home
            </Link>
          }
        />
      </Card>
    </AdminPage>
  );
}
