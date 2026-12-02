import { describe, expect, it } from "vitest";

import { splitLinkedText } from "@/features/content/utils/linkPhrases";

describe("splitLinkedText", () => {
  it("leaves ordinary text alone", () => {
    expect(splitLinkedText("Nothing to link here.")).toEqual([{ text: "Nothing to link here." }]);
  });

  it("links the exact phrases, only to the pages they name", () => {
    expect(splitLinkedText("See our Terms of Use and Privacy Policy.")).toEqual([
      { text: "See our " },
      { text: "Terms of Use", href: "/terms" },
      { text: " and " },
      { text: "Privacy Policy", href: "/privacy" },
      { text: "." },
    ]);
  });

  it("is case-sensitive, so a lower-case mention stays plain text", () => {
    expect(splitLinkedText("our Research-Use-Only policy")).toEqual([
      { text: "our Research-Use-Only policy" },
    ]);
    expect(splitLinkedText("Research-Use-Only Policy")[0]?.href).toBe("/research-use-only");
  });

  it("links Shipping & Payment and the contact page", () => {
    expect(splitLinkedText("See Shipping & Payment or the contact page")).toEqual([
      { text: "See " },
      { text: "Shipping & Payment", href: "/shipping" },
      { text: " or the " },
      { text: "contact page", href: "/contact" },
    ]);
  });
});
