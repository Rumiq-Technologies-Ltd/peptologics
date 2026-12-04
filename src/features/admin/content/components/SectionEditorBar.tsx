"use client";

import Link from "next/link";
import { ChevronRightIcon, EyeIcon, ExternalLinkIcon } from "lucide-react";
import { Fragment } from "react";

import { Button } from "@/components/ui/button";
import { RowActionsButton, RowActionsMenu } from "@/features/admin/components/RowActionsMenu";
import { cn } from "@/utils/cn";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

interface SectionEditorBarProps {
  /** The steps between "Content" and the section, if any (for example the page's name). */
  trail: string[];
  title: string;
  liveHref: string;
  dirty: boolean;
  saving: boolean;
  busy: boolean;
  canPreview: boolean;
  previewOpen: boolean;
  onTogglePreview: () => void;
  canRestore: boolean;
  onRestore: () => void;
}

/**
 * The editor's header. It stays at the top while the form scrolls, so Save and publish is always
 * in reach, whatever the length of the page. One Save control: it submits the form around it.
 */
export function SectionEditorBar({
  trail,
  title,
  liveHref,
  dirty,
  saving,
  busy,
  canPreview,
  previewOpen,
  onTogglePreview,
  canRestore,
  onRestore,
}: SectionEditorBarProps) {
  return (
    <header className="border-ink-200 shadow-panel sticky top-14 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border bg-white px-4 py-3">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb">
          <ol className="text-ink-600 flex flex-wrap items-center gap-1 text-sm">
            <li>
              <Link href="/admin/content" className="text-brand-600 font-medium hover:underline">
                Content
              </Link>
            </li>
            {trail.map((step) => (
              <Fragment key={step}>
                <li aria-hidden="true">
                  <ChevronRightIcon className="size-3.5" />
                </li>
                <li>{step}</li>
              </Fragment>
            ))}
          </ol>
        </nav>
        <div className="flex items-center gap-3">
          <h1 className="admin-page-title truncate">{title}</h1>
          {dirty ? (
            <span className="text-warning shrink-0 text-xs font-medium">Unsaved changes</span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button asChild variant="ghost">
          <a href={liveHref} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">View live page</span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </Button>
        {canPreview ? (
          <Button
            type="button"
            variant="outline"
            aria-pressed={previewOpen}
            onClick={onTogglePreview}
            className={cn(previewOpen && "bg-brand-50 border-brand-200")}
          >
            <EyeIcon aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Preview</span>
          </Button>
        ) : null}
        <RowActionsMenu label="More actions">
          <RowActionsButton onSelect={onRestore} disabled={!canRestore || busy}>
            {canRestore ? "Restore previous…" : "Restore previous… (no earlier version yet)"}
          </RowActionsButton>
        </RowActionsMenu>
        <Button type="submit" disabled={saving || busy}>
          <PendingLabel pending={saving} idle="Save and publish" busy="Saving…" />
        </Button>
      </div>
    </header>
  );
}
