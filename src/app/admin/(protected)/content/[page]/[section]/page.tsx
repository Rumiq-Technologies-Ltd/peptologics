import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SectionForm } from "@/features/admin/content/components/SectionForm";
import { getContentAdmin } from "@/features/admin/content/services/container.server";
import { CONTENT_PAGES, SECTIONS, sectionIdOf } from "@/features/content/constants/registry";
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
  const pageLabel = CONTENT_PAGES.find((candidate) => candidate.id === page)?.label ?? page;

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-ink-600 text-sm">
        <Link href="/admin/content" className="underline underline-offset-4">
          Content
        </Link>{" "}
        / {pageLabel}
      </p>
      <h1 className="text-ink-950 mt-2 text-2xl font-bold">{edit.label}</h1>
      <p className="text-ink-700 mt-1 text-sm">{edit.description}</p>

      <div className="mt-6">
        {/* Keyed by version, so "Reload the latest version" remounts the form with fresh text. */}
        <SectionForm key={edit.version} edit={edit} uploadEnabled={images !== null} />
      </div>
    </div>
  );
}
