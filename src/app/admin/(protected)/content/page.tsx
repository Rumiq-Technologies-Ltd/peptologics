import type { Metadata } from "next";
import Link from "next/link";

import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { getContentAdmin } from "@/features/admin/content/services/container.server";
import { requireAdmin } from "@/lib/admin/authorize.server";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PageHeader } from "@/features/admin/components/PageHeader";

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
      <PageHeader
        title="Content"
        description="Change the words on the site. A save is live at once; pages refresh within about a minute. Every section keeps its earlier versions, so Restore previous is one click away."
      />

      <div className="space-y-8">
        {pages.map((page) => (
          <section key={page.id} aria-labelledby={`page-${page.id}`}>
            <h2 id={`page-${page.id}`} className="text-ink-950 text-lg font-semibold">
              {page.label}
            </h2>
            <ul className="border-ink-200 mt-3 divide-y rounded-lg border bg-white">
              {page.sections.map((section) => {
                const [pageId, sectionId] = section.id.split("/");
                return (
                  <li key={section.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-ink-950 font-medium">{section.label}</p>
                      <p className="text-ink-600 text-sm">{section.description}</p>
                      <p className="text-ink-600 mt-1 text-xs">
                        {section.isDefault ? (
                          "Original text"
                        ) : (
                          <>
                            Edited · version {section.version}
                            {section.updatedAt ? (
                              <>
                                {" · saved "}
                                <LocalTime value={section.updatedAt} />
                              </>
                            ) : null}
                          </>
                        )}
                        {section.unreadable ? " · saved text unreadable, showing the original" : ""}
                      </p>
                    </div>
                    <Link
                      href={`/admin/content/${pageId}/${sectionId}`}
                      aria-label={`Edit ${page.label}: ${section.label}`}
                      className="text-primary text-sm font-medium underline underline-offset-4"
                    >
                      Edit
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </AdminPage>
  );
}
