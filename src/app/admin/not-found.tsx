import Link from "next/link";
import { SearchXIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

export default function AdminNotFound() {
  return (
    <main id="admin-main" className="p-4 sm:p-8">
      <AdminPage width="form">
        <Card>
          <EmptyState
            icon={SearchXIcon}
            titleAs="h1"
            title="Page not found"
            description="That admin page does not exist."
            action={
              <Link href="/admin" className={buttonVariants()}>
                Back to admin home
              </Link>
            }
          />
        </Card>
      </AdminPage>
    </main>
  );
}
