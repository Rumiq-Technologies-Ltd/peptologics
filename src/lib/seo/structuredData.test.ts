import { describe, expect, it } from "vitest";

import { buildOrganizationSchema } from "@/lib/seo/structuredData";

describe("buildOrganizationSchema contact details (D50)", () => {
  it("has no telephone or address while Settings has none", () => {
    const schema = buildOrganizationSchema("Notice", {});
    expect(schema).not.toHaveProperty("telephone");
    expect(schema).not.toHaveProperty("address");
    expect(buildOrganizationSchema("Notice")).not.toHaveProperty("telephone");
  });

  it("carries the phone and address exactly as the footer shows them once filled", () => {
    const schema = buildOrganizationSchema("Notice", {
      telephone: "+1 (555) 010-0100",
      address: "1 Lab Way\nSuite 2\nSpringfield",
    });
    expect(schema).toMatchObject({
      telephone: "+1 (555) 010-0100",
      address: "1 Lab Way, Suite 2, Springfield",
    });
  });

  it("each is independent", () => {
    expect(buildOrganizationSchema("Notice", { telephone: "555 0100" })).not.toHaveProperty(
      "address",
    );
    expect(buildOrganizationSchema("Notice", { address: "1 Lab Way" })).not.toHaveProperty(
      "telephone",
    );
  });
});
