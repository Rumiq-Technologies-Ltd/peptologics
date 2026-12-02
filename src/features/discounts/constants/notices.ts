/**
 * What the visitor is told when a discount they expected did not apply (D48). The server sends
 * only the kind; every sentence lives here, so the success page never echoes a string from a URL.
 */
export const DISCOUNT_NOTICE_KINDS = [
  "dropped",
  "code_invalid",
  "code_used",
  "code_outbid",
  "unchecked",
] as const;

export type DiscountNoticeKind = (typeof DISCOUNT_NOTICE_KINDS)[number];

export const DISCOUNT_NOTICE_MESSAGES: Record<DiscountNoticeKind, string> = {
  dropped: "That discount was no longer available, so your inquiry was sent without it.",
  code_invalid: "That code is no longer valid, so your inquiry was sent without it.",
  code_used:
    "That code has already been used with this email address, so your inquiry was sent without it.",
  code_outbid:
    "Your code was valid, but an automatic discount is worth more, so that one was applied. Only one discount applies to an inquiry.",
  unchecked: "We could not check that code, so your inquiry was sent without it.",
};

export function isDiscountNoticeKind(value: unknown): value is DiscountNoticeKind {
  return typeof value === "string" && (DISCOUNT_NOTICE_KINDS as readonly string[]).includes(value);
}
