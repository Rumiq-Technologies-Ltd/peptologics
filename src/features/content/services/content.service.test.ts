import { beforeEach, describe, expect, it, vi } from "vitest";

const logger = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger }));

import { SECTIONS } from "@/features/content/constants/registry";
import type { ContentRepository } from "@/features/content/services/content.repository";
import { createContentService, resolveSection } from "@/features/content/services/content.service";

beforeEach(() => vi.clearAllMocks());

function repositoryWith(items: Record<string, unknown>[]): ContentRepository {
  return {
    listPageItems: vi.fn().mockResolvedValue(items),
    getSectionItem: vi.fn(),
    commit: vi.fn(),
  };
}

const PROMO = { SK: "SECTION#shipping-promotion", content: { text: "Free shipping over $500" } };

describe("resolveSection", () => {
  it("returns the shipped text when there is no item", () => {
    expect(resolveSection("site/footer", undefined)).toBe(SECTIONS["site/footer"].defaults);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("returns the stored text when it passes the schema", () => {
    expect(resolveSection("site/shipping-promotion", PROMO)).toEqual({
      text: "Free shipping over $500",
    });
  });

  it("falls back to the shipped text, and warns, when the item no longer passes its schema", () => {
    const broken = { SK: "SECTION#shipping-promotion", content: { text: "<script>" } };

    expect(resolveSection("site/shipping-promotion", broken)).toBe(
      SECTIONS["site/shipping-promotion"].defaults,
    );
    expect(logger.warn).toHaveBeenCalledWith("content_section_unreadable", {
      section: "site/shipping-promotion",
    });
  });

  it("falls back when the stored content is missing or the wrong shape", () => {
    expect(resolveSection("site/footer", { SK: "SECTION#footer" })).toBe(
      SECTIONS["site/footer"].defaults,
    );
    expect(resolveSection("site/footer", { SK: "SECTION#footer", content: "text" })).toBe(
      SECTIONS["site/footer"].defaults,
    );
  });
});

describe("createContentService", () => {
  it("reads a section from one page Query", async () => {
    const repository = repositoryWith([PROMO]);
    const service = createContentService({ repository });

    expect(await service.getSection("site/shipping-promotion")).toEqual({
      text: "Free shipping over $500",
    });
    expect(await service.getSection("site/footer")).toBe(SECTIONS["site/footer"].defaults);
    expect(repository.listPageItems).toHaveBeenCalledWith("site");
  });

  it("ignores items that are not one of the page's sections", async () => {
    const repository = repositoryWith([{ SK: "SECTION#something-else", content: {} }]);
    const items = await createContentService({ repository }).loadPage("site");

    expect(items).toEqual({});
  });

  it("never throws when the table cannot be read: the shipped text stands in, and it is logged", async () => {
    const repository = repositoryWith([]);
    vi.mocked(repository.listPageItems).mockRejectedValue(new Error("AccessDenied"));
    const service = createContentService({ repository });

    expect(await service.getSection("home/hero")).toBe(SECTIONS["home/hero"].defaults);
    expect(logger.warn).toHaveBeenCalledWith(
      "content_page_read_failed",
      expect.objectContaining({ page: "home" }),
    );
  });
});

describe("shipped legal text that follows the minimum age (D50)", () => {
  const text = (id: "legal-terms/page" | "legal-research-use-only/page", age?: number) =>
    JSON.stringify(
      resolveSection(id, undefined, age === undefined ? undefined : { minimumAge: age }),
    );

  it("states the age from Settings in the Terms and the Research-Use-Only Policy", () => {
    expect(text("legal-terms/page", 18)).toContain("at least 18 years of age");
    expect(text("legal-terms/page", 18)).not.toContain("at least 21");
    expect(text("legal-research-use-only/page", 25)).toContain("Be at least 25 years of age.");
  });

  it("states 21 when no setting is given", () => {
    expect(text("legal-terms/page")).toContain("at least 21 years of age");
  });

  it("leaves a page the Owner edited in Content alone, whatever the setting", () => {
    const edited = { SK: "SECTION#page", content: SECTIONS["legal-terms/page"].defaults };
    expect(resolveSection("legal-terms/page", edited, { minimumAge: 18 })).toEqual(
      SECTIONS["legal-terms/page"].defaults,
    );
  });

  it("does not change text that does not follow a setting", () => {
    expect(resolveSection("legal-privacy/page", undefined, { minimumAge: 18 })).toBe(
      SECTIONS["legal-privacy/page"].defaults,
    );
  });
});
