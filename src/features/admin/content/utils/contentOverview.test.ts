import { describe, expect, it } from "vitest";

import type { SectionId } from "@/features/content/constants/registry";

import type { PageSummary, SectionSummary } from "../types";

import { buildOverview, livePathOf, pageTitleOf, sectionHref } from "./contentOverview";

function section(id: SectionId, over: Partial<SectionSummary> = {}): SectionSummary {
  return {
    id,
    label: id,
    description: "",
    isDefault: true,
    version: 0,
    updatedAt: null,
    unreadable: false,
    ...over,
  };
}

function page(id: string, ids: SectionId[]): PageSummary {
  return { id, label: id, sections: ids.map((sectionId) => section(sectionId)) };
}

const EDITOR_PAGES = [
  page("home", ["home/hero", "home/steps", "home/standards", "home/faq"]),
  page("about", ["about/hero", "about/main", "about/aside"]),
  page("contact", ["contact/intro"]),
  page("lab-testing", ["lab-testing/intro"]),
  page("site", ["site/shipping-promotion", "site/footer"]),
];

const LEGAL_PAGES = [
  page("legal-privacy", ["legal-privacy/page"]),
  page("legal-terms", ["legal-terms/page"]),
  page("legal-shipping", ["legal-shipping/page"]),
  page("legal-research-use-only", ["legal-research-use-only/page"]),
  page("compliance", ["compliance/notices"]),
];

describe("buildOverview", () => {
  it("makes Website pages and Site-wide for an Editor, with no legal group", () => {
    const groups = buildOverview(EDITOR_PAGES);

    expect(groups.map((group) => group.title)).toEqual(["Website pages", "Site-wide"]);
    expect(groups[0]!.cards.map((card) => card.title)).toEqual([
      "Home page",
      "About page",
      "Contact page",
      "Lab testing page",
    ]);
    expect(groups[1]!.cards[0]!.rows).toHaveLength(2);
  });

  it("puts the five legal items in one list, in order, for the Owner", () => {
    const groups = buildOverview([...EDITOR_PAGES, ...LEGAL_PAGES]);

    expect(groups.map((group) => group.title)).toEqual([
      "Website pages",
      "Site-wide",
      "Legal & compliance",
    ]);
    const legal = groups[2]!;
    expect(legal.cards).toHaveLength(1);
    expect(legal.cards[0]!.rows.map((row) => row.id)).toEqual([
      "legal-privacy/page",
      "legal-terms/page",
      "legal-shipping/page",
      "legal-research-use-only/page",
      "compliance/notices",
    ]);
  });

  it("gives every row the address of its editor and every page card a public page", () => {
    const [pages] = buildOverview(EDITOR_PAGES);
    expect(pages!.cards[0]!.rows[1]!.href).toBe("/admin/content/home/steps");
    expect(pages!.cards.map((card) => card.viewHref)).toEqual([
      "/",
      "/about",
      "/contact",
      "/lab-testing",
    ]);
  });

  it("leaves a group out when there is nothing in it", () => {
    expect(buildOverview([])).toEqual([]);
  });
});

describe("section addresses", () => {
  it("opens the editor at /admin/content/<page>/<section>", () => {
    expect(sectionHref("site/footer")).toBe("/admin/content/site/footer");
  });

  it("knows where each section shows on the public site", () => {
    expect(livePathOf("home/faq")).toBe("/");
    expect(livePathOf("legal-privacy/page")).toBe("/privacy");
    expect(livePathOf("legal-terms/page")).toBe("/terms");
    expect(livePathOf("legal-shipping/page")).toBe("/shipping");
    expect(livePathOf("legal-research-use-only/page")).toBe("/research-use-only");
    expect(livePathOf("lab-testing/intro")).toBe("/lab-testing");
  });

  it("names the page in the breadcrumb, except for a legal page, which is its own page", () => {
    expect(pageTitleOf("about/main")).toBe("About page");
    expect(pageTitleOf("site/footer")).toBe("Shipping line and footer");
    expect(pageTitleOf("legal-terms/page")).toBeNull();
  });
});
