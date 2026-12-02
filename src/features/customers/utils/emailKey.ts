import { createHmac } from "node:crypto";

/**
 * The lookup key of a customer (D49, ADR-045): HMAC-SHA256 of the already-normalised email,
 * keyed with `RATE_LIMIT_SALT`. Pure, with no repository imports, so the app and the backfill
 * script derive the same key. The key only finds the customer's random id; it is never shown.
 *
 * Rotating the salt changes every key, so the guard items must be re-keyed
 * (`scripts/backfill-customers.ts --rekey`); no customer or order changes.
 */
export function customerEmailKey(normalizedEmail: string, salt: string): string {
  return createHmac("sha256", salt).update(`customer-key:${normalizedEmail}`).digest("hex");
}
