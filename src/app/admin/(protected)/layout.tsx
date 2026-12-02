import { AdminShell } from "@/features/admin/components/AdminShell";
import { InquiriesPausedBanner } from "@/features/admin/settings/components/InquiriesPausedBanner";
import { getSettingsService } from "@/features/settings/services/settings.server";
import { requireAdmin } from "@/lib/admin/authorize.server";

/**
 * Frames every signed-in admin page. It checks access so the shell never renders for the wrong
 * person, but a layout does not stop its pages from rendering: each page calls `requireAdmin`
 * itself with the role it needs. While inquiries are paused a banner says so on every page (D50).
 */
export default async function ProtectedAdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdmin({ role: "editor" });
  // Never throws: an unreadable setting means "not paused" and no banner.
  const pause = await getSettingsService().getPause();

  return (
    <AdminShell email={session.email} role={session.role}>
      <InquiriesPausedBanner pause={pause} role={session.role} />
      {children}
    </AdminShell>
  );
}
