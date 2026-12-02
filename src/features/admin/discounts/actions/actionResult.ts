import type { AdminDiscount } from "@/features/admin/discounts/types";

/** What every discount server action returns to the form or list. Plain data, safe for the browser. */
export type DiscountActionResult =
  | { success: true; message: string; discount?: AdminDiscount }
  | {
      success: false;
      message: string;
      code: "VALIDATION_FAILED" | "VERSION_CONFLICT" | "NOT_FOUND" | "ERROR";
      fieldErrors?: Record<string, string[]>;
    };
