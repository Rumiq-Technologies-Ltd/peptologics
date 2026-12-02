import { z } from "zod";

import { normalizeCouponCode } from "@/features/discounts/utils/code";

/**
 * The one discount schema, used by the admin form in the browser and by the server action that
 * saves it (D48). Neither side trusts the other: the action parses again.
 *
 * Money is typed in dollars, because that is how staff think of it, and stored as integer cents
 * by the service (ADR-002). A percentage is a whole number. Dates reach the server as ISO strings:
 * the form converts the staff member's local time before it calls the action.
 */

export const DISCOUNT_METHODS = ["code", "automatic"] as const;
export const DISCOUNT_KINDS = ["order", "products"] as const;
export const DISCOUNT_VALUE_TYPES = ["percent", "fixed"] as const;
export const DISCOUNT_MINIMUMS = ["none", "spend", "items"] as const;

export const MAX_LABEL_LENGTH = 60;
export const MAX_ANNOUNCEMENT_LENGTH = 120;
export const MAX_CODE_INPUT_LENGTH = 40;
const MAX_FIXED_DOLLARS = 10_000;
const MAX_ITEMS = 1_000;
const MAX_USES = 1_000_000;
const MAX_TARGETS = 60;

function isWholeCents(dollars: number): boolean {
  return Math.abs(dollars * 100 - Math.round(dollars * 100)) < 1e-6;
}

function isDate(value: string): boolean {
  return value.length > 0 && !Number.isNaN(Date.parse(value));
}

const targetSchema = z.object({
  productName: z.string().trim().min(1).max(120),
  /** Set for one strength (matched by this id); null means every strength, matched by name. */
  productId: z.uuid().nullable(),
  /** Display only, for one strength. */
  strengthMg: z.number().positive().nullable(),
});

const optionalNumber = (error: string) => z.number({ error }).optional();

export const discountInputSchema = z
  .object({
    method: z.enum(DISCOUNT_METHODS, { error: "Choose how the discount is applied." }),
    code: z.string().trim().max(MAX_CODE_INPUT_LENGTH, "Keep the code short.").optional(),
    label: z
      .string()
      .trim()
      .min(2, "Enter the name customers will see.")
      .max(MAX_LABEL_LENGTH, `Keep the name under ${MAX_LABEL_LENGTH} characters.`),
    announcement: z
      .string()
      .trim()
      .max(
        MAX_ANNOUNCEMENT_LENGTH,
        `Keep the announcement under ${MAX_ANNOUNCEMENT_LENGTH} characters.`,
      )
      .optional(),
    kind: z.enum(DISCOUNT_KINDS, { error: "Choose what the discount applies to." }),
    valueType: z.enum(DISCOUNT_VALUE_TYPES, { error: "Choose percentage or fixed amount." }),
    /**
     * Whole percent, or dollars for a fixed amount. An empty box reads as NaN, which is allowed
     * here and refused below: a type error on this field would stop the other checks from running,
     * and staff should see every problem at once.
     */
    value: z.union([z.number(), z.nan()], { error: "Enter the discount value as a number." }),
    targets: z.array(targetSchema).max(MAX_TARGETS, "Too many products chosen."),
    minimum: z.enum(DISCOUNT_MINIMUMS),
    minSpend: optionalNumber("Enter the minimum spend as a number."),
    minItems: optionalNumber("Enter the minimum item count as a whole number."),
    maxUses: optionalNumber("Enter the limit as a whole number."),
    oncePerCustomer: z.boolean(),
    startsAt: z.string().refine(isDate, "Choose a start date and time."),
    endsAt: z.string().optional(),
  })
  .superRefine((input, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    if (input.method === "code") {
      const code = normalizeCouponCode(input.code ?? "");
      if (code.length < 3) issue("code", "Enter a code of at least 3 letters or numbers.");
    }

    if (Number.isNaN(input.value) || input.value <= 0) {
      issue(
        "value",
        Number.isNaN(input.value)
          ? "Enter the discount value as a number."
          : "The value must be more than zero.",
      );
    } else if (input.valueType === "percent") {
      if (!Number.isInteger(input.value) || input.value > 100) {
        issue("value", "A percentage is a whole number from 1 to 100.");
      }
    } else if (input.value > MAX_FIXED_DOLLARS || !isWholeCents(input.value)) {
      issue("value", "Use an amount up to $10,000 with at most two decimal places.");
    }

    if (input.kind === "products" && input.targets.length === 0) {
      issue("targets", "Choose at least one product.");
    }

    if (input.minimum === "spend") {
      if (input.minSpend === undefined || input.minSpend <= 0 || !isWholeCents(input.minSpend)) {
        issue("minSpend", "Enter a minimum spend above zero, with at most two decimals.");
      }
    }
    if (input.minimum === "items") {
      if (
        input.minItems === undefined ||
        !Number.isInteger(input.minItems) ||
        input.minItems < 1 ||
        input.minItems > MAX_ITEMS
      ) {
        issue("minItems", "Enter a whole number of items, at least 1.");
      }
    }

    if (
      input.maxUses !== undefined &&
      (!Number.isInteger(input.maxUses) || input.maxUses < 1 || input.maxUses > MAX_USES)
    ) {
      issue("maxUses", "Enter a whole number of uses, at least 1.");
    }

    if (input.endsAt && input.endsAt.length > 0) {
      if (!isDate(input.endsAt)) issue("endsAt", "Choose a valid end date and time.");
      else if (isDate(input.startsAt) && Date.parse(input.endsAt) <= Date.parse(input.startsAt)) {
        issue("endsAt", "The end must be after the start.");
      }
    }
  });

export type DiscountInput = z.infer<typeof discountInputSchema>;

/** Field errors in the shape the form shows, keyed by field name. */
export function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (errors[key] ??= []).push(issue.message);
  }

  return errors;
}
