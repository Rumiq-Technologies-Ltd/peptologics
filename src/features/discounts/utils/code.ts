/**
 * Discount code text helpers. Pure, shared by the cart, the server and the admin.
 *
 * Moved here from the old coupon module with the same behaviour: every code the site has
 * ever accepted still normalises to the same key.
 */

/** Longest code we will even look up. Slack against a pasted essay, not a rule. */
export const MAX_CODE_LENGTH = 40;

/**
 * Canonicalises a typed code: upper-cased and stripped of everything but letters, digits and
 * hyphens, so " research2026 " and "Research 2026" reach the same discount. Being generous here
 * costs nothing and saves a support email from someone whose phone autocapitalised.
 */
export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, MAX_CODE_LENGTH);
}
