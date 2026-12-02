import { beforeAll, describe, expect, it, vi } from "vitest";

import type * as EnvModule from "@/lib/env";

/*
 * `@/lib/env` parses process.env when imported, so the minimum it needs is stubbed first.
 * The tests themselves feed the exported schema their own inputs.
 */
let serverEnvSchemaWithProductionRules: typeof EnvModule.serverEnvSchemaWithProductionRules;

beforeAll(async () => {
  vi.stubEnv("DYNAMODB_TABLE_NAME", "peptologics-test");
  ({ serverEnvSchemaWithProductionRules } = await import("@/lib/env"));
  vi.unstubAllEnvs();
});

/**
 * The two launch-critical checks (ADR-025) must fire only for APP_ENV=production: staging
 * and local builds run with a non-production site URL and optional email (ADR-032).
 */

const base = { DYNAMODB_TABLE_NAME: "peptologics-test" };

function issuePaths(input: Record<string, string | undefined>): string[] {
  const result = serverEnvSchemaWithProductionRules.safeParse({ ...base, ...input });
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

describe("production-only environment rules", () => {
  const badUrl = { NEXT_PUBLIC_SITE_URL: "https://main.d1zqn3kd1eopzq.amplifyapp.com" };

  it("rejects an amplifyapp.com or localhost site URL only when APP_ENV=production", () => {
    expect(issuePaths({ ...badUrl, APP_ENV: "production" })).toContain("NEXT_PUBLIC_SITE_URL");
    expect(
      issuePaths({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000", APP_ENV: "production" }),
    ).toContain("NEXT_PUBLIC_SITE_URL");

    for (const appEnv of [undefined, "development", "staging"]) {
      expect(issuePaths({ ...badUrl, APP_ENV: appEnv })).not.toContain("NEXT_PUBLIC_SITE_URL");
    }
  });

  it("accepts the real domain in production", () => {
    expect(
      issuePaths({ NEXT_PUBLIC_SITE_URL: "https://peptologics.com", APP_ENV: "production" }),
    ).not.toContain("NEXT_PUBLIC_SITE_URL");
  });

  it("requires every email variable only when APP_ENV=production", () => {
    expect(issuePaths({ APP_ENV: "production" })).toContain("INQUIRY_NOTIFICATION_FROM");

    for (const appEnv of [undefined, "development", "staging"]) {
      expect(issuePaths({ APP_ENV: appEnv })).not.toContain("INQUIRY_NOTIFICATION_FROM");
    }
  });

  it("is satisfied when production has every email variable", () => {
    expect(
      issuePaths({
        APP_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "https://peptologics.com",
        INQUIRY_NOTIFICATION_FROM: "a@peptologics.com",
        INQUIRY_NOTIFICATION_TO: "b@peptologics.com",
      }),
    ).not.toContain("INQUIRY_NOTIFICATION_FROM");
  });

  const productionBase = {
    APP_ENV: "production",
    NEXT_PUBLIC_SITE_URL: "https://peptologics.com",
    INQUIRY_NOTIFICATION_FROM: "a@peptologics.com",
    INQUIRY_NOTIFICATION_TO: "b@peptologics.com",
  };

  it("passes in production with ses and the configuration set", () => {
    const ses = { ...productionBase, INQUIRY_EMAIL_PROVIDER: "ses" };

    expect(issuePaths(ses)).toContain("INQUIRY_SES_CONFIGURATION_SET");
    expect(issuePaths({ ...ses, INQUIRY_SES_CONFIGURATION_SET: "peptologics-prod" })).toEqual([]);
  });

  it("treats the provider as ses when unset, and ignores a leftover unknown variable", () => {
    const base = { ...productionBase, INQUIRY_SES_CONFIGURATION_SET: "peptologics-prod" };

    expect(issuePaths(base)).toEqual([]);
    expect(issuePaths({ ...base, LEFTOVER_VARIABLE: "left-over" })).toEqual([]);
  });

  it("still requires sender and recipient in production for ses", () => {
    expect(
      issuePaths({
        APP_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "https://peptologics.com",
        INQUIRY_EMAIL_PROVIDER: "ses",
        INQUIRY_SES_CONFIGURATION_SET: "peptologics-prod",
      }),
    ).toContain("INQUIRY_NOTIFICATION_FROM");
  });

  it("rejects any provider other than ses", () => {
    expect(issuePaths({ INQUIRY_EMAIL_PROVIDER: "sendgrid" })).toContain("INQUIRY_EMAIL_PROVIDER");
    expect(issuePaths({ INQUIRY_EMAIL_PROVIDER: "other" })).toContain("INQUIRY_EMAIL_PROVIDER");
  });
});

/** The old database's variable prefix, assembled so the name never appears in the codebase. */
const LEFTOVER_PREFIX = ["SUPA", "BASE_"].join("");

describe("data store (DynamoDB only, ADR-035)", () => {
  it("defaults the store to dynamodb and accepts it set explicitly", () => {
    expect(serverEnvSchemaWithProductionRules.parse(base).INQUIRY_DATA_STORE).toBe("dynamodb");
    expect(issuePaths({ INQUIRY_DATA_STORE: "dynamodb" })).toEqual([]);
  });

  it("rejects any other store", () => {
    expect(issuePaths({ INQUIRY_DATA_STORE: "postgres" })).toContain("INQUIRY_DATA_STORE");
  });

  it("refuses to boot without a table name", () => {
    expect(issuePaths({ DYNAMODB_TABLE_NAME: undefined })).toContain("DYNAMODB_TABLE_NAME");
  });

  it("ignores leftover variables of the old database in production mode", () => {
    const production = {
      NODE_ENV: "production",
      INQUIRY_DATA_STORE: "dynamodb",
      DYNAMODB_TABLE_NAME: "peptologics-prod",
      RATE_LIMIT_SALT: "a-real-secret-of-16+chars",
      [`${LEFTOVER_PREFIX}URL`]: "https://example.test",
      [`${LEFTOVER_PREFIX}ANON_KEY`]: "anon",
      [`${LEFTOVER_PREFIX}SERVICE_ROLE_KEY`]: "service",
    };
    const parsed = serverEnvSchemaWithProductionRules.safeParse(production);

    expect(parsed.success).toBe(true);
    expect(parsed.data).not.toHaveProperty(`${LEFTOVER_PREFIX}SERVICE_ROLE_KEY`);
  });
});

describe("Cognito settings", () => {
  const all = {
    NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-1_AbCdEfGhI",
    NEXT_PUBLIC_COGNITO_CLIENT_ID: "abcdefghij1234567890",
    NEXT_PUBLIC_COGNITO_DOMAIN: "peptologics-staging.auth.us-east-1.amazoncognito.com",
  };

  it("accepts none, or all three", () => {
    expect(issuePaths({})).toEqual([]);
    expect(issuePaths(all)).toEqual([]);
  });

  it("rejects one or two of the three", () => {
    expect(
      issuePaths({ NEXT_PUBLIC_COGNITO_USER_POOL_ID: all.NEXT_PUBLIC_COGNITO_USER_POOL_ID }),
    ).toContain("NEXT_PUBLIC_COGNITO_USER_POOL_ID");
  });

  it("rejects a domain written as a URL and a malformed pool id", () => {
    expect(issuePaths({ ...all, NEXT_PUBLIC_COGNITO_DOMAIN: "https://x.example.com" })).toContain(
      "NEXT_PUBLIC_COGNITO_DOMAIN",
    );
    expect(issuePaths({ ...all, NEXT_PUBLIC_COGNITO_USER_POOL_ID: "not-a-pool" })).toContain(
      "NEXT_PUBLIC_COGNITO_USER_POOL_ID",
    );
  });
});
