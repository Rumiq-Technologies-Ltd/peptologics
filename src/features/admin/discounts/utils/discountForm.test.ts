import { describe, expect, it } from "vitest";

import { buildCatalogChoices } from "@/features/admin/discounts/utils/discountForm";

describe("buildCatalogChoices", () => {
  it("groups strengths of one product, each with its own id, sorted", () => {
    const choices = buildCatalogChoices([
      { id: "b", name: "BPC-157", strengthMg: 10, strengthUnit: "mg" },
      { id: "a", name: "BPC-157", strengthMg: 5, strengthUnit: "mg" },
      { id: "p", name: "PL3", strengthMg: 10, strengthUnit: "mg" },
    ]);

    expect(choices).toEqual([
      {
        name: "BPC-157",
        unit: "mg",
        strengths: [
          { id: "a", strengthMg: 5 },
          { id: "b", strengthMg: 10 },
        ],
      },
      { name: "PL3", unit: "mg", strengths: [{ id: "p", strengthMg: 10 }] },
    ]);
  });
});
