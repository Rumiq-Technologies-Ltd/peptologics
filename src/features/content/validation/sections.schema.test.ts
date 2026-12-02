import { describe, expect, it } from "vitest";

import { SECTIONS, type SectionId } from "@/features/content/constants/registry";
import {
  MAX_FAQ_ITEMS,
  homeFaqSchema,
  homeStepsSchema,
  legalPageSchema,
  pageIntroSchema,
  shippingPromotionSchema,
} from "@/features/content/validation/sections.schema";

const IDS = Object.keys(SECTIONS) as SectionId[];

describe("the text that ships in the code", () => {
  it.each(IDS)("%s passes its own schema, so Restore to original always works", (id) => {
    expect(SECTIONS[id].schema.safeParse(SECTIONS[id].defaults).success).toBe(true);
  });

  it.each(IDS)("%s parses back to exactly itself (no cleaning changes the wording)", (id) => {
    const parsed = SECTIONS[id].schema.parse(SECTIONS[id].defaults);
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(
      JSON.parse(JSON.stringify(SECTIONS[id].defaults)),
    );
  });
});

describe("plain text rules", () => {
  it("trims, collapses whitespace and removes invisible characters", () => {
    const parsed = shippingPromotionSchema.parse({ text: "  Free ​shipping\n  today " });
    expect(parsed.text).toBe("Free shipping today");
  });

  it("refuses HTML, with a message staff can act on", () => {
    const result = shippingPromotionSchema.safeParse({ text: "Free <b>shipping</b>" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Use plain text only: remove the < and > characters.",
    );
  });

  it("refuses empty required text and over-long text", () => {
    expect(shippingPromotionSchema.safeParse({ text: "   " }).error?.issues[0]?.message).toBe(
      "Enter the shipping line.",
    );
    expect(
      shippingPromotionSchema.safeParse({ text: "x".repeat(81) }).error?.issues[0]?.message,
    ).toBe("The shipping line must be 80 characters or fewer.");
  });

  it("applies the same limits to every field of a page intro", () => {
    expect(pageIntroSchema.safeParse({ eyebrow: "a", title: "b", lead: "c" }).success).toBe(true);
    expect(pageIntroSchema.safeParse({ eyebrow: "a", title: "b", lead: "<c>" }).success).toBe(
      false,
    );
  });
});

describe("lists", () => {
  const step = { title: "t", detail: "d" };

  it("keeps the steps at exactly four, because the layout is built for four", () => {
    expect(homeStepsSchema.safeParse({ heading: "h", steps: [step, step, step] }).success).toBe(
      false,
    );
    expect(
      homeStepsSchema.safeParse({ heading: "h", steps: [step, step, step, step, step] }).success,
    ).toBe(false);
    expect(
      homeStepsSchema.safeParse({ heading: "h", steps: [step, step, step, step] }).success,
    ).toBe(true);
  });

  it("allows 1 to 20 questions", () => {
    const item = { question: "q", answer: "a" };
    expect(homeFaqSchema.safeParse({ items: [] }).success).toBe(false);
    expect(homeFaqSchema.safeParse({ items: [item] }).success).toBe(true);
    expect(
      homeFaqSchema.safeParse({ items: Array.from({ length: MAX_FAQ_ITEMS + 1 }, () => item) })
        .success,
    ).toBe(false);
  });

  it("stores an empty bold lead-in as absent", () => {
    const parsed = legalPageSchema.parse({
      eyebrow: "e",
      title: "t",
      blocks: [{ type: "paragraph", lead: "  ", text: "x" }],
    });
    expect(parsed.blocks[0]).toEqual({ type: "paragraph", text: "x" });
  });

  it("checks each legal block by its type", () => {
    const base = { eyebrow: "e", title: "t" };
    expect(legalPageSchema.safeParse({ ...base, blocks: [] }).success).toBe(false);
    expect(
      legalPageSchema.safeParse({ ...base, blocks: [{ type: "list", ordered: false, items: [] }] })
        .success,
    ).toBe(false);
    expect(
      legalPageSchema.safeParse({ ...base, blocks: [{ type: "script", text: "x" }] }).success,
    ).toBe(false);
    expect(
      legalPageSchema.safeParse({
        ...base,
        blocks: [
          { type: "heading", text: "h" },
          { type: "list", ordered: true, items: [{ text: "one" }] },
        ],
      }).success,
    ).toBe(true);
  });
});
