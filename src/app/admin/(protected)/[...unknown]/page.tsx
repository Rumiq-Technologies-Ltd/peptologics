import { notFound } from "next/navigation";

import { requireAdmin } from "@/lib/admin/authorize.server";

/**
 * Any admin address that is not a page: the "Page not found" message inside the admin frame, not
 * a bare page. Signed-out visitors go to sign-in first, like every other admin address.
 */
export default async function AdminUnknownPage(): Promise<never> {
  await requireAdmin({ role: "editor" });
  notFound();
}
