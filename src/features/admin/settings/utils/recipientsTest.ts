import { createHash } from "node:crypto";

/** A stable fingerprint of a recipient list: order and letter case do not matter. */
export function hashRecipientList(addresses: readonly string[]): string {
  const canonical = addresses
    .map((address) => address.trim().toLowerCase())
    .sort()
    .join("\n");
  return createHash("sha256").update(canonical).digest("hex");
}
