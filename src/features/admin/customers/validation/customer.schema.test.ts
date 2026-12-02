import { describe, expect, it } from "vitest";

import {
  customerNotesSchema,
  MAX_CUSTOMER_NOTES_LENGTH,
  MAX_CUSTOMER_TAGS,
  MAX_TAG_LENGTH,
  tagSchema,
  tagsSchema,
} from "@/features/admin/customers/validation/customer.schema";

describe("tagSchema", () => {
  it("cleans a tag: trimmed, lower-case, single spaces", () => {
    expect(tagSchema.parse("  Whole   SALE ")).toBe("whole sale");
  });

  it("allows exactly 30 characters and refuses 31", () => {
    expect(tagSchema.safeParse("a".repeat(MAX_TAG_LENGTH)).success).toBe(true);
    expect(tagSchema.safeParse("a".repeat(MAX_TAG_LENGTH + 1)).success).toBe(false);
  });

  it.each(["", "   ", "<script>", "-start", "a/b"])("refuses %j", (value) => {
    expect(tagSchema.safeParse(value).success).toBe(false);
  });
});

describe("tagsSchema", () => {
  it("allows 10 tags and refuses 11", () => {
    const tags = (count: number) => Array.from({ length: count }, (_, i) => `tag${i}`);

    expect(tagsSchema.safeParse(tags(MAX_CUSTOMER_TAGS)).success).toBe(true);
    expect(tagsSchema.safeParse(tags(MAX_CUSTOMER_TAGS + 1)).success).toBe(false);
  });

  it("treats tags that clean to the same text as one", () => {
    expect(tagsSchema.parse(["VIP", " vip "])).toEqual(["vip"]);
  });
});

describe("customerNotesSchema", () => {
  it("accepts 2000 characters, refuses 2001, and allows an empty note (it clears)", () => {
    expect(customerNotesSchema.safeParse("a".repeat(MAX_CUSTOMER_NOTES_LENGTH)).success).toBe(true);
    expect(customerNotesSchema.safeParse("a".repeat(MAX_CUSTOMER_NOTES_LENGTH + 1)).success).toBe(
      false,
    );
    expect(customerNotesSchema.parse("   ")).toBe("");
  });

  it("strips control characters", () => {
    expect(customerNotesSchema.parse("hi\u0000there")).not.toContain("\u0000");
  });
});
