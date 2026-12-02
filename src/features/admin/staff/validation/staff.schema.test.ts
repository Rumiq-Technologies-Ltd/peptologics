import { describe, expect, it } from "vitest";

import { inviteStaffSchema, staffEmailSchema, staffIdSchema } from "./staff.schema";

describe("staffEmailSchema", () => {
  it("trims and lower-cases", () => {
    expect(staffEmailSchema.parse("  Ana@Example.com ")).toBe("ana@example.com");
  });

  it.each(["", "ana", "ana@", "@example.com", "a b@example.com", "a@example", 'a"@example.com'])(
    "refuses %j",
    (value) => {
      expect(staffEmailSchema.safeParse(value).success).toBe(false);
    },
  );

  it("refuses an address longer than 254 characters", () => {
    expect(staffEmailSchema.safeParse(`${"a".repeat(250)}@example.com`).success).toBe(false);
  });
});

describe("inviteStaffSchema", () => {
  it("accepts an owner or an editor and nothing else", () => {
    expect(inviteStaffSchema.safeParse({ email: "a@example.com", role: "owner" }).success).toBe(
      true,
    );
    expect(inviteStaffSchema.safeParse({ email: "a@example.com", role: "root" }).success).toBe(
      false,
    );
  });
});

describe("staffIdSchema", () => {
  it("refuses empty, whitespace and very long ids", () => {
    expect(staffIdSchema.safeParse("").success).toBe(false);
    expect(staffIdSchema.safeParse("a b").success).toBe(false);
    expect(staffIdSchema.safeParse("x".repeat(129)).success).toBe(false);
    expect(staffIdSchema.safeParse("abc-123").success).toBe(true);
  });
});
