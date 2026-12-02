import "server-only";

import { customerEmailKey } from "@/features/customers/utils/emailKey";
import { normalizeCustomerEmail } from "@/features/discounts/utils/customerEmail";
import { env } from "@/lib/env";

/**
 * One customer per email address: trimmed, lower-cased, `+tag` removed (the discount rule), then
 * keyed. Returns the lookup key, never the email.
 */
export function hashCustomerIdentity(email: string): string {
  return customerEmailKey(normalizeCustomerEmail(email), env.RATE_LIMIT_SALT);
}
