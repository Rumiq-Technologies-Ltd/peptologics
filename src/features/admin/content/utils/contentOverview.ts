import { ROUTES } from "@/constants/routes";
import type { SectionId } from "@/features/content/constants/registry";

import type { PageSummary, SectionSummary } from "../types";

/** One section as a row of the overview: where it opens and what it says about itself. */
export interface OverviewRow extends SectionSummary {
  href: string;
}

export interface OverviewCard {
  id: string;
  title: string;
  /** The public page the card's text appears on. Null when there is no single page. */
  viewHref: string | null;
  rows: OverviewRow[];
}

export interface OverviewGroup {
  id: "pages" | "site" | "legal";
  title: string;
  cards: OverviewCard[];
}

/** Content pages in the order each group shows them. */
const PAGES_GROUP = ["home", "about", "contact", "lab-testing"] as const;
const LEGAL_GROUP = [
  "legal-privacy",
  "legal-terms",
  "legal-shipping",
  "legal-research-use-only",
  "compliance",
] as const;

/** The name staff see on a page's card and in the editor's breadcrumb. */
const PAGE_TITLES: Record<string, string> = {
  home: "Home page",
  about: "About page",
  contact: "Contact page",
  "lab-testing": "Lab testing page",
  site: "Shipping line and footer",
};

/** Where each content page shows on the public site, for the "View page" links. */
const LIVE_PATHS: Record<string, string> = {
  home: ROUTES.home,
  about: ROUTES.about,
  contact: ROUTES.contact,
  "lab-testing": ROUTES.labTesting,
  site: ROUTES.home,
  "legal-privacy": ROUTES.privacy,
  "legal-terms": ROUTES.terms,
  "legal-shipping": ROUTES.shipping,
  "legal-research-use-only": ROUTES.researchUseOnly,
  // The long notice is in the footer of every page.
  compliance: ROUTES.home,
};

/** The admin address of a section's editor. */
export function sectionHref(id: SectionId): string {
  return `/admin/content/${id}`;
}

/** The public page that shows a section, for "View live page". */
export function livePathOf(id: SectionId): string {
  const [page = ""] = id.split("/");
  return LIVE_PATHS[page] ?? ROUTES.home;
}

/**
 * The breadcrumb between "Content" and the section name. A legal page is its own section, so it
 * has no middle step.
 */
export function pageTitleOf(id: SectionId): string | null {
  const [page = ""] = id.split("/");
  return PAGE_TITLES[page] ?? null;
}

function toRow(section: SectionSummary): OverviewRow {
  return { ...section, href: sectionHref(section.id) };
}

function cardOf(page: PageSummary): OverviewCard {
  return {
    id: page.id,
    title: PAGE_TITLES[page.id] ?? page.label,
    viewHref: LIVE_PATHS[page.id] ?? null,
    rows: page.sections.map(toRow),
  };
}

/**
 * Lays the pages the role may edit out as Website pages, Site-wide and Legal & compliance. The
 * legal items share one card. A group with nothing in it (the legal group for an Editor) is left
 * out. The server already decided which pages the role sees; this only arranges them.
 */
export function buildOverview(pages: readonly PageSummary[]): OverviewGroup[] {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const pick = (ids: readonly string[]): PageSummary[] => ids.flatMap((id) => byId.get(id) ?? []);

  const legalPages = pick(LEGAL_GROUP);
  const sitePage = byId.get("site");

  const groups: OverviewGroup[] = [
    { id: "pages", title: "Website pages", cards: pick(PAGES_GROUP).map(cardOf) },
    { id: "site", title: "Site-wide", cards: sitePage ? [cardOf(sitePage)] : [] },
    {
      id: "legal",
      title: "Legal & compliance",
      cards:
        legalPages.length > 0
          ? [
              {
                id: "legal",
                title: "Legal pages and notices",
                viewHref: null,
                rows: legalPages.flatMap((page) => page.sections.map(toRow)),
              },
            ]
          : [],
    },
  ];

  return groups.filter((group) => group.cards.length > 0);
}
