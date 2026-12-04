import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminPage } from "@/features/admin/components/AdminPage";
import { SectionForm } from "@/features/admin/content/components/SectionForm";
import { getContentAdmin } from "@/features/admin/content/services/container.server";
import { SECTIONS, sectionIdOf } from "@/features/content/constants/registry";
import { requireAdmin } from "@/lib/admin/authorize.server";

export const metadata: Metadata = { title: "Edit content" };

/**
 * One section's form. The role the section needs is checked here, so an Editor who types the
 * address of a legal page or the compliance notices is sent to "No access" (D46).
 */
export default async function AdminContentSectionPage(
  props: PageProps<"/admin/content/[page]/[section]">,
) {
  const { page, section } = await props.params;
  const id = sectionIdOf(page, section);
  if (!id) {
    await requireAdmin({ role: "editor" });
    notFound();
  }

  await requireAdmin({ role: SECTIONS[id].access });

  const { content, images } = getContentAdmin();
  const edit = await content.getForEdit(id);

  return (
    <AdminPage width="form">
      {/* Keyed by version, so "Reload the latest version" remounts the form with fresh text. */}
      <SectionForm key={edit.version} edit={edit} uploadEnabled={images !== null} />
    </AdminPage>
  );
}
