import Link from "next/link";
import { SearchXIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

export default function ContentNotFound() {
  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={SearchXIcon}
          titleAs="h1"
          title="Section not found"
          description="There is no editable section at that address."
          action={
            <Link href="/admin/content" className={buttonVariants()}>
              Back to content
            </Link>
          }
        />
      </Card>
    </AdminPage>
  );
}
