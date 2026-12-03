import { ExternalLinkIcon } from "lucide-react";

import { DataTableRowLink } from "@/features/admin/components/DataTable";

import type { PageSummary } from "../types";
import { buildOverview, type OverviewCard, type OverviewRow } from "../utils/contentOverview";

import { EditedDate } from "./EditedDate";

function RowStatus({ row }: { row: OverviewRow }) {
  return (
    <div className="shrink-0 text-right text-sm">
      {row.isDefault ? (
        <span className="text-ink-600">Original text</span>
      ) : row.updatedAt ? (
        <span className="text-ink-700">
          <EditedDate value={row.updatedAt} />
        </span>
      ) : (
        <span className="text-ink-700">Edited</span>
      )}
      {row.unreadable ? (
        <p className="text-warning mt-0.5 text-xs">Saved text unreadable; showing the original</p>
      ) : null}
    </div>
  );
}

function SectionRow({ row }: { row: OverviewRow }) {
  return (
    <li className="hover:bg-ink-50 has-[a:focus-visible]:bg-ink-50 relative flex items-center gap-4 px-4 py-3">
      <div className="min-w-0 flex-1">
        <DataTableRowLink href={row.href}>{row.label}</DataTableRowLink>
        <p className="text-ink-600 mt-0.5 text-sm">{row.description}</p>
      </div>
      <RowStatus row={row} />
    </li>
  );
}

function PageCard({ card }: { card: OverviewCard }) {
  const headingId = `content-card-${card.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="border-ink-200 overflow-hidden rounded-xl border bg-white"
    >
      <div className="border-ink-200 bg-ink-50 flex items-center justify-between gap-3 border-b px-4 py-3">
        <h3 id={headingId} className="text-ink-950 font-semibold">
          {card.title}
        </h3>
        {card.viewHref ? (
          <a
            href={card.viewHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${card.title} (opens in a new tab)`}
            className="text-brand-600 inline-flex items-center gap-1 text-sm font-medium hover:underline"
          >
            View page
            <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
          </a>
        ) : null}
      </div>
      <ul className="divide-ink-200 divide-y">
        {card.rows.map((row) => (
          <SectionRow key={row.id} row={row} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Every editable page, in three groups. The server decides which pages the role may see (the
 * legal group is Owner only), so an Editor's list simply has no such group.
 */
export function ContentOverview({ pages }: { pages: readonly PageSummary[] }) {
  const groups = buildOverview(pages);

  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`content-group-${group.id}`} className="space-y-3">
          <h2 id={`content-group-${group.id}`} className="admin-section-title">
            {group.title}
          </h2>
          <div className="space-y-4">
            {group.cards.map((card) => (
              <PageCard key={card.id} card={card} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
