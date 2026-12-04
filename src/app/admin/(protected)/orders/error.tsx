"use client";

import Link from "next/link";

import { TriangleAlertIcon } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

/** Orders error boundary. The message is never shown: it may hold internal detail. */
export default function OrdersError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <AdminPage width="form">
      <Card>
        <EmptyState
          icon={TriangleAlertIcon}
          titleAs="h1"
          title="Orders could not be loaded"
          description={
            <>
              This is on our side, not yours. Your customers&apos; inquiries are safe. Try again,
              and if it keeps happening, tell the developer
              {error.digest ? ` and quote ${error.digest}` : ""}.
            </>
          }
          action={
            <div className="flex gap-3">
              <Button onClick={() => retry()}>Try again</Button>
              <Link href="/admin" className={buttonVariants({ variant: "outline" })}>
                Back to admin home
              </Link>
            </div>
          }
        />
      </Card>
    </AdminPage>
  );
}
