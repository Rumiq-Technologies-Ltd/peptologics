import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LegalDocument } from "@/features/content/components/LegalDocument";
import { SHIPPING_DEFAULT, TERMS_DEFAULT } from "@/features/content/constants/defaults.legal";

describe("LegalDocument", () => {
  it("renders the title, headings, paragraphs and lists", () => {
    render(<LegalDocument page={SHIPPING_DEFAULT} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Shipping & Payment" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "How an order is placed" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("puts a bold lead-in before its text, with the space outside the bold", () => {
    const { container } = render(<LegalDocument page={SHIPPING_DEFAULT} />);

    expect(container.querySelector("li strong")?.textContent).toBe("Submit an inquiry.");
    expect(container.querySelector("li")?.innerHTML).toMatch(/<\/strong> Build a list/);
  });

  it("links the phrases that name a page, and nothing else", () => {
    render(<LegalDocument page={TERMS_DEFAULT} />);

    expect(screen.getByRole("link", { name: "Research-Use-Only Policy" })).toHaveAttribute(
      "href",
      "/research-use-only",
    );
    expect(screen.getByRole("link", { name: "Shipping & Payment" })).toHaveAttribute(
      "href",
      "/shipping",
    );
    expect(screen.getByRole("link", { name: "contact page" })).toHaveAttribute("href", "/contact");
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("never renders staff text as markup", () => {
    const { container } = render(
      <LegalDocument
        page={{
          eyebrow: "e",
          title: "t",
          blocks: [{ type: "paragraph", text: "<img src=x onerror=alert(1)>" }],
        }}
      />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("p")[1]?.textContent).toBe("<img src=x onerror=alert(1)>");
  });

  it("renders an ordered list as <ol>", () => {
    const { container } = render(
      <LegalDocument
        page={{
          eyebrow: "e",
          title: "t",
          blocks: [{ type: "list", ordered: true, items: [{ text: "a" }] }],
        }}
      />,
    );

    expect(container.querySelector("ol")).not.toBeNull();
  });
});
