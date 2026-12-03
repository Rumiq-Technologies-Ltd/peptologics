import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { SectionId } from "@/features/content/constants/registry";

import type { PageSummary, SectionSummary } from "../types";

import { ContentOverview } from "./ContentOverview";

function section(id: SectionId, label: string, over: Partial<SectionSummary> = {}): SectionSummary {
  return {
    id,
    label,
    description: `About ${label}`,
    isDefault: true,
    version: 0,
    updatedAt: null,
    unreadable: false,
    ...over,
  };
}

const EDITED = "2026-12-02T10:30:00.000Z";

const EDITOR_PAGES: PageSummary[] = [
  {
    id: "home",
    label: "Home page",
    sections: [
      section("home/hero", "Top of the page", { isDefault: false, version: 3, updatedAt: EDITED }),
      section("home/faq", "Frequently asked questions"),
    ],
  },
  { id: "about", label: "About page", sections: [section("about/hero", "Top of the page")] },
  { id: "contact", label: "Contact page", sections: [section("contact/intro", "Top of the page")] },
  {
    id: "lab-testing",
    label: "Lab testing page",
    sections: [section("lab-testing/intro", "Top of the page")],
  },
  {
    id: "site",
    label: "Every page",
    sections: [
      section("site/shipping-promotion", "Shipping offer line"),
      section("site/footer", "Footer text"),
    ],
  },
];

const LEGAL_PAGES: PageSummary[] = [
  {
    id: "legal-privacy",
    label: "Legal",
    sections: [section("legal-privacy/page", "Privacy Policy")],
  },
  { id: "legal-terms", label: "Legal", sections: [section("legal-terms/page", "Terms of Use")] },
  {
    id: "legal-shipping",
    label: "Legal",
    sections: [section("legal-shipping/page", "Shipping & Payment")],
  },
  {
    id: "legal-research-use-only",
    label: "Legal",
    sections: [section("legal-research-use-only/page", "Research-Use-Only Policy")],
  },
  {
    id: "compliance",
    label: "Compliance",
    sections: [section("compliance/notices", "Compliance notices")],
  },
];

describe("ContentOverview", () => {
  it("lists the groups in order, as an Owner sees them", () => {
    render(<ContentOverview pages={[...EDITOR_PAGES, ...LEGAL_PAGES]} />);

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Website pages", "Site-wide", "Legal & compliance"]);
  });

  it("shows an Editor no legal group", () => {
    render(<ContentOverview pages={EDITOR_PAGES} />);

    expect(screen.getByRole("heading", { name: "Website pages" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Site-wide" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Legal & compliance" })).not.toBeInTheDocument();
    expect(screen.queryByText("Privacy Policy")).not.toBeInTheDocument();
    expect(screen.queryByText("Compliance notices")).not.toBeInTheDocument();
  });

  it("puts all five legal items in one list inside one card", () => {
    render(<ContentOverview pages={[...EDITOR_PAGES, ...LEGAL_PAGES]} />);

    const card = screen.getByRole("region", { name: "Legal pages and notices" });
    const links = within(card).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Privacy Policy",
      "Terms of Use",
      "Shipping & Payment",
      "Research-Use-Only Policy",
      "Compliance notices",
    ]);
    expect(within(card).getAllByText("Original text")).toHaveLength(5);
  });

  it("gives a page card a View page link that opens in a new tab", () => {
    render(<ContentOverview pages={EDITOR_PAGES} />);

    const card = screen.getByRole("region", { name: "About page" });
    const view = within(card).getByRole("link", { name: /View About page/ });
    expect(view).toHaveAttribute("href", "/about");
    expect(view).toHaveAttribute("target", "_blank");
    expect(view).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("opens a section from its name, a real link that the whole row follows", () => {
    render(<ContentOverview pages={EDITOR_PAGES} />);

    const card = screen.getByRole("region", { name: "Home page" });
    const link = within(card).getByRole("link", { name: "Frequently asked questions" });
    expect(link).toHaveAttribute("href", "/admin/content/home/faq");
    // The stretched link covers the row.
    expect(link.className).toContain("after:absolute");
  });

  it('says "Original text" for an unedited section and "Edited <date>" with the exact time for an edited one', () => {
    render(<ContentOverview pages={EDITOR_PAGES} />);

    const card = screen.getByRole("region", { name: "Home page" });
    const rows = within(card).getAllByRole("listitem");

    expect(within(rows[1]!).getByText("Original text")).toBeInTheDocument();
    const edited = within(rows[0]!).getByText(/^Edited \d{1,2} \w{3}$/);
    expect(edited).toHaveTextContent(/Edited 2 Dec|Edited 3 Dec/);
    expect(edited).toHaveAttribute("datetime", EDITED);
    expect(edited.getAttribute("title")).toContain("2026");
    expect(within(rows[0]!).queryByText("Original text")).not.toBeInTheDocument();
  });

  it("flags saved text that can no longer be read", () => {
    render(
      <ContentOverview
        pages={[
          {
            id: "contact",
            label: "Contact page",
            sections: [section("contact/intro", "Top of the page", { unreadable: true })],
          },
        ]}
      />,
    );
    expect(screen.getByText(/Saved text unreadable/)).toBeInTheDocument();
  });

  it("uses the light divider the tables use, not a dark one", () => {
    render(<ContentOverview pages={EDITOR_PAGES} />);
    const list = within(screen.getByRole("region", { name: "Home page" })).getByRole("list");
    expect(list.className).toContain("divide-ink-200");
  });
});
