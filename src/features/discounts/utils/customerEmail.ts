/**
 * The customer identity for "one use per customer" (D48): the email, lower-cased, trimmed, with a
 * "+tag" removed from the local part, so `a+b@x.com` and `a@x.com` are the same customer.
 *
 * This is a soft limit by nature: someone with a second address is a second customer, and staff
 * price every inquiry by hand anyway. Pure so it can be tested and shared.
 */
export function normalizeCustomerEmail(email: string): string {
  const cleaned = email.trim().toLowerCase();
  const at = cleaned.lastIndexOf("@");
  if (at < 1) return cleaned;

  const local = cleaned.slice(0, at);
  const domain = cleaned.slice(at + 1);
  const plus = local.indexOf("+");
  const base = plus > 0 ? local.slice(0, plus) : local;

  return `${base}@${domain}`;
}
