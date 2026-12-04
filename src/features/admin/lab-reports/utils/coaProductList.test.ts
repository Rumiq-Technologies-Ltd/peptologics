import { describe, expect, it } from "vitest";

import type { CoaProductSummary } from "@/features/admin/lab-reports/types";

import {
  DEFAULT_COA_FILTERS,
  buildCoaListHref,
  coaListFigures,
  filterCoaProducts,
  parseCoaTab,
} from "./coaProductList";

function summary(name: string, slug: string, currentCount: number): CoaProductSummary {
  return {
    product: { id: slug, name, slug, status: "active", strength: 10, strengthUnit: "mg" },
    currentCount,
    labs: currentCount ? ["axiom"] : [],
    hasOtherCompanyReport: false,
    hasNoCoa: currentCount === 0,
  };
}

const LIST = [
  summary("MOTS-c", "mots-c-10mg", 1),
  summary("Ipamorelin", "ipamorelin-10mg", 1),
  summary("Semax", "semax-10mg", 0),
];

describe("filterCoaProducts", () => {
  it("returns everything by default", () => {
    expect(filterCoaProducts(LIST, DEFAULT_COA_FILTERS)).toHaveLength(3);
  });

  it("shows only products with no COA", () => {
    const result = filterCoaProducts(LIST, { search: "", noCoaOnly: true });
    expect(result.map((s) => s.product.name)).toEqual(["Semax"]);
  });

  it("searches the name and the web address, ignoring case and spaces around it", () => {
    expect(filterCoaProducts(LIST, { search: "  IPA ", noCoaOnly: false })).toHaveLength(1);
    expect(filterCoaProducts(LIST, { search: "mots-c-10", noCoaOnly: false })).toHaveLength(1);
    expect(filterCoaProducts(LIST, { search: "zzz", noCoaOnly: false })).toHaveLength(0);
  });

  it("combines the search and the no-COA filter", () => {
    expect(filterCoaProducts(LIST, { search: "mots", noCoaOnly: true })).toHaveLength(0);
  });
});

describe("lab reports address and figures", () => {
  it("only reads filter=none", () => {
    expect(parseCoaTab("none")).toBe("none");
    expect(parseCoaTab("x")).toBe("all");
    expect(parseCoaTab(undefined)).toBe("all");
  });

  it("builds the address without defaults", () => {
    expect(buildCoaListHref({ tab: "all", search: "" })).toBe("/admin/lab-reports");
    expect(buildCoaListHref({ tab: "none", search: " bpc " })).toBe(
      "/admin/lab-reports?filter=none&q=bpc",
    );
  });

  it("counts missing among active products only", () => {
    const make = (status: string, currentCount: number, hasNoCoa: boolean) =>
      ({
        product: { id: "i", name: "n", slug: "s", status, strength: 1, strengthUnit: "mg" },
        currentCount,
        labs: [],
        hasOtherCompanyReport: false,
        hasNoCoa,
      }) as CoaProductSummary;
    expect(
      coaListFigures([
        make("active", 2, false),
        make("active", 0, true),
        make("archived", 0, true),
      ]),
    ).toEqual({ missing: 1, withCurrent: 1, totalCurrent: 2 });
  });
});
