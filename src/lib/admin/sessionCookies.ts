/**
 * How long the admin's sign-in cookies live (ADR-038).
 *
 * The refresh token is what keeps someone signed in, and Cognito's app client lets it live 7 days.
 * The cookie that carries it is set to the same 7 days with an explicit `Max-Age`, so it is a
 * persistent cookie that survives closing the browser, and it never outlives the token. The library
 * default is one year, which is far longer than the token it holds.
 */
export const ADMIN_SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/**
 * The cookie options for the token cookies. httpOnly and Secure are enforced by the library;
 * Strict is stated so a change of mind is a visible diff. The short-lived state and PKCE cookies
 * for the round trip to Cognito are set by the library with their own options (Lax, 5 minutes).
 */
export const ADMIN_TOKEN_COOKIE_OPTIONS = {
  sameSite: "strict",
  maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
} as const;

interface CookieLike {
  name: string;
  value: string;
}

const REFRESH_TOKEN_SUFFIX = ".refreshToken";

/**
 * The cookies a proxy response should set after a token refresh.
 *
 * A refresh rewrites the refresh-token cookie with the same value, which would restart its
 * 7 days every time someone browses. Cognito's token is not renewed by that, so the cookie would
 * outlive it. An unchanged refresh token is therefore left alone, and the browser keeps the cookie
 * (and its expiry) from sign-in. A changed one (rotation) is set, as a new token.
 */
export function cookiesAfterRefresh<T extends CookieLike>(
  refreshed: readonly T[],
  current: ReadonlyMap<string, string>,
): T[] {
  return refreshed.filter(
    (cookie) =>
      !(cookie.name.endsWith(REFRESH_TOKEN_SUFFIX) && current.get(cookie.name) === cookie.value),
  );
}
