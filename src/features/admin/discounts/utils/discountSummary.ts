import type { DiscountInput } from "@/features/discounts/validation/discount.schema";
import { formatCurrencyExact } from "@/utils/formatCurrency";

/**
 * The plain-language summary of a discount as it is being typed: "15% off the whole order · code
 * LAB15 · no end date". Pure, so the form's Summary card and the closed sections' one-liners
 * share it. Dates are the form's own local `YYYY-MM-DDTHH:mm`.
 */

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

function day(local: string | undefined): string | null {
  if (!local) return null;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : DAY_MONTH.format(date);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function describeOff(values: DiscountInput): string {
  if (!isNumber(values.value)) return "Value not set";
  return values.valueType === "percent"
    ? `${values.value}% off`
    : `${formatCurrencyExact(Math.round(values.value * 100))} off`;
}

function describeTarget(values: DiscountInput): string {
  if (values.kind === "order") return "the whole order";
  const targets = values.targets ?? [];
  const first = targets[0];
  if (!first) return "chosen products (none chosen yet)";
  const name =
    first.strengthMg === null ? first.productName : `${first.productName} ${first.strengthMg} mg`;
  return targets.length === 1 ? name : `${name} and ${targets.length - 1} more`;
}

/** The one-line summary of the minimum requirement. */
export function describeMinimumInput(values: DiscountInput): string {
  if (values.minimum === "spend" && isNumber(values.minSpend)) {
    return `${formatCurrencyExact(Math.round(values.minSpend * 100))} minimum spend`;
  }
  if (values.minimum === "items" && isNumber(values.minItems)) {
    return `${values.minItems}+ items`;
  }
  return "No minimum";
}

/** The one-line summary of the usage limits. */
export function describeLimitsInput(values: DiscountInput): string {
  const parts: string[] = [];
  if (isNumber(values.maxUses)) parts.push(`Up to ${values.maxUses} uses`);
  if (values.oncePerCustomer) parts.push("one per customer");
  return parts.length > 0 ? parts.join(" · ") : "No limit";
}

/** The one-line summary of the active dates. */
export function describeDatesInput(values: DiscountInput, now: Date): string {
  const start = values.startsAt ? new Date(values.startsAt) : null;
  const starts =
    start && !Number.isNaN(start.getTime()) && start > now
      ? `Starts ${day(values.startsAt)}`
      : "Starts now";
  const end = day(values.endsAt);
  return `${starts} · ${end ? `ends ${end}` : "no end date"}`;
}

/** The one-line summary of the announcement. */
export function describeAnnouncementInput(values: DiscountInput): string {
  return values.announcement?.trim() ? "Shown in the top strip" : "Not shown";
}

/** The whole discount in one line, for the Summary card. */
export function describeDiscountSummary(values: DiscountInput, now: Date): string {
  const code = values.code?.trim().toUpperCase();
  const parts = [
    `${describeOff(values)} ${describeTarget(values)}`,
    values.method === "code" ? (code ? `code ${code}` : "code not set") : "automatic",
  ];
  if (values.minimum !== "none") parts.push(describeMinimumInput(values));
  if (isNumber(values.maxUses)) parts.push(`${values.maxUses} uses at most`);
  if (values.oncePerCustomer) parts.push("one per customer");
  const dates = describeDatesInput(values, now);
  parts.push(dates.replace("Starts now · ", "").replace("Starts now", ""));
  return parts.filter(Boolean).join(" · ");
}
