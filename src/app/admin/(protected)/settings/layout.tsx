import { AdminPage } from "@/features/admin/components/AdminPage";
import { SettingsNav } from "@/features/admin/settings/components/SettingsNav";
import { requireAdmin } from "@/lib/admin/authorize.server";

/**
 * The frame of every Settings page: the sub-menu beside (desktop) or above (phone) the page. The
 * whole area is Owner only; each page checks again, because a layout does not stop its pages from
 * rendering.
 */
export default async function SettingsLayout({ children }: LayoutProps<"/admin/settings">) {
  await requireAdmin({ role: "owner" });

  return (
    <AdminPage width="list">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        <SettingsNav />
        <div className="min-w-0 flex-1 space-y-6 lg:max-w-3xl">{children}</div>
      </div>
    </AdminPage>
  );
}
