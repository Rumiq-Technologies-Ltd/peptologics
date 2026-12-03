import type { Metadata } from "next";

import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { ContentOverview } from "@/features/admin/content/components/ContentOverview";
import { getContentAdmin } from "@/features/admin/content/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Content" };

/**
 * The editable pages and their sections (D46). Legal text and the compliance notices are Owner only:
 * an Editor's list does not show them, and each form page checks the role again.
 */
export default async function AdminContentPage() {
  const session = await requireAdmin({ role: "editor" });
  const pages = await getContentAdmin().content.listPages(session.role);

  return (
    <AdminPage width="form">
      <PageHeader title="Content" description="Changes go live within about a minute." />
      <ContentOverview pages={pages} />
    </AdminPage>
  );
}
