import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LockIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { EmptyState } from "@/features/admin/components/EmptyState";
import { ADMIN_PATHS } from "@/lib/admin/paths";
import { getAdminSession } from "@/lib/admin/session.server";

export const metadata: Metadata = { title: "No access" };

/**
 * Where a signed-in person in neither group lands. It needs a verified session but no role, so
 * it does not call `requireAdmin`. Someone who does have a role is sent on to the admin.
 */
export default async function NoAccessPage() {
  const session = await getAdminSession();

  if (!session) redirect(ADMIN_PATHS.signIn);
  if (session.role) redirect(ADMIN_PATHS.home);

  return (
    <main id="admin-main" className="p-4 sm:p-8">
      <AdminPage width="form">
        <Card>
          <EmptyState
            icon={LockIcon}
            titleAs="h1"
            title="No access"
            description={`${session.email} is signed in, but this account has not been given a role. Ask the site owner to add you, then sign in again.`}
            action={
              <Button asChild>
                <a href={ADMIN_PATHS.signOut}>Sign out</a>
              </Button>
            }
          />
        </Card>
      </AdminPage>
    </main>
  );
}
