import { describe, expect, it } from "vitest";

import {
  ADMIN_SESSION_MAX_AGE_SECONDS,
  ADMIN_TOKEN_COOKIE_OPTIONS,
  cookiesAfterRefresh,
} from "./sessionCookies";

const REFRESH = "CognitoIdentityServiceProvider.client.staff-1.refreshToken";
const ACCESS = "CognitoIdentityServiceProvider.client.staff-1.accessToken";

describe("the admin token cookie options", () => {
  it("are Strict and last exactly 7 days, no longer", () => {
    expect(ADMIN_SESSION_MAX_AGE_SECONDS).toBe(604800);
    expect(ADMIN_TOKEN_COOKIE_OPTIONS).toEqual({ sameSite: "strict", maxAge: 604800 });
  });
});

describe("cookiesAfterRefresh", () => {
  it("does not rewrite an unchanged refresh token, so its 7 days keep counting from sign-in", () => {
    const set = cookiesAfterRefresh(
      [
        { name: ACCESS, value: "new-access" },
        { name: REFRESH, value: "same-refresh" },
      ],
      new Map([
        [ACCESS, "old-access"],
        [REFRESH, "same-refresh"],
      ]),
    );

    expect(set.map((cookie) => cookie.name)).toEqual([ACCESS]);
  });

  it("sets a refresh token that did change (rotation), as a new token", () => {
    const set = cookiesAfterRefresh(
      [{ name: REFRESH, value: "rotated" }],
      new Map([[REFRESH, "old"]]),
    );
    expect(set).toEqual([{ name: REFRESH, value: "rotated" }]);
  });

  it("sets a refresh token cookie that was not there before", () => {
    expect(cookiesAfterRefresh([{ name: REFRESH, value: "first" }], new Map())).toHaveLength(1);
  });

  it("passes every other cookie through, and keeps the cookie's other fields", () => {
    const access = { name: ACCESS, value: "a", maxAge: 604800 };
    expect(cookiesAfterRefresh([access], new Map([[ACCESS, "a"]]))).toEqual([access]);
  });
});
