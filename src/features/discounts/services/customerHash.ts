import "server-only";

import { createHmac } from "node:crypto";

import { normalizeCustomerEmail } from "@/features/discounts/utils/customerEmail";
import { env } from "@/lib/env";

/**
 * The key of a customer's use item: HMAC-SHA256 of the normalised email, keyed with
 * `RATE_LIMIT_SALT`. No plain email is ever stored with a discount (D48).
 *
 * Rotating `RATE_LIMIT_SALT` changes every hash, so every once-per-customer limit starts again
 * from zero. That is the only way a limit resets; documented in `docs/database.md`.
 */
export function hashCustomerEmail(email: string): string {
  return createHmac("sha256", env.RATE_LIMIT_SALT)
    .update(`discount-customer:${normalizeCustomerEmail(email)}`)
    .digest("hex");
}
