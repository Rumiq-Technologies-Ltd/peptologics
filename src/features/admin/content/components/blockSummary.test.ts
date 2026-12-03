import { describe, expect, it } from "vitest";

import { blockSummary } from "./blockSummary";

describe("blockSummary", () => {
  it("shows a heading's text", () => {
    expect(blockSummary({ type: "heading", text: "Use of the site" })).toBe("Use of the site");
  });

  it("joins a paragraph's bold lead-in and text", () => {
    expect(blockSummary({ type: "paragraph", lead: "Eligibility.", text: "You must be 21." })).toBe(
      "Eligibility. You must be 21.",
    );
  });

  it("shows the first item of a list", () => {
    expect(
      blockSummary({
        type: "list",
        items: [{ lead: "", text: "First point" }, { text: "Second point" }],
      }),
    ).toBe("First point");
  });

  it("collapses line breaks and shortens a long first line", () => {
    const summary = blockSummary({ type: "paragraph", text: `one\n\ntwo ${"x".repeat(200)}` });
    expect(summary.startsWith("one two ")).toBe(true);
    expect(summary.length).toBeLessThanOrEqual(90);
    expect(summary.endsWith("…")).toBe(true);
  });

  it("says (empty) for a block nothing has been written in", () => {
    expect(blockSummary({ type: "heading", text: "  " })).toBe("(empty)");
    expect(blockSummary(undefined)).toBe("(empty)");
  });
});
