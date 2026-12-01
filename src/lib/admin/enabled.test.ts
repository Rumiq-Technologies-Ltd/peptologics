import { describe, expect, it } from "vitest";

import { isAdminEnabled, type AdminGateInput } from "@/lib/admin/enabled";

const on: AdminGateInput = {
  INQUIRY_DATA_STORE: "dynamodb",
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-1_AbCdEfGhI",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "abcdefghij1234567890",
  NEXT_PUBLIC_COGNITO_DOMAIN: "peptologics-staging.auth.us-east-1.amazoncognito.com",
};

describe("isAdminEnabled", () => {
  it("is on in every environment, production included, when everything is set", () => {
    expect(isAdminEnabled(on)).toBe(true);
  });

  it("is off without the Cognito settings, so live stays a 404 until they are set", () => {
    expect(
      isAdminEnabled({
        INQUIRY_DATA_STORE: "dynamodb",
      }),
    ).toBe(false);
  });

  it("is off on Supabase", () => {
    expect(isAdminEnabled({ ...on, INQUIRY_DATA_STORE: "supabase" })).toBe(false);
  });

  it.each([
    "NEXT_PUBLIC_COGNITO_USER_POOL_ID",
    "NEXT_PUBLIC_COGNITO_CLIENT_ID",
    "NEXT_PUBLIC_COGNITO_DOMAIN",
  ] as const)("is off when %s is missing", (name) => {
    expect(isAdminEnabled({ ...on, [name]: undefined })).toBe(false);
  });
});
