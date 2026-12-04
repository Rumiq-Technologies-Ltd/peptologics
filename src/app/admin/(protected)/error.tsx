"use client";

import { TriangleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";

/** Admin error boundary. The message is never shown: it may hold internal detail. */
export default function AdminError({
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
          title="Something went wrong"
          description={
            <>
              This is on our side, not yours. Try again, and if it keeps happening, tell the
              developer
              {error.digest ? ` and quote ${error.digest}` : ""}.
            </>
          }
          action={<Button onClick={() => retry()}>Try again</Button>}
        />
      </Card>
    </AdminPage>
  );
}
