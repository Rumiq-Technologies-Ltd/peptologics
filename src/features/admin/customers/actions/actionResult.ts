import type { AdminCustomer } from "@/features/admin/customers/types";

/** What every customer server action returns to the screen. Plain data, safe for the browser. */
export type CustomerActionResult =
  | {
      success: true;
      message: string;
      customer?: AdminCustomer;
      /** Set by the export only: the file's text and its name. */
      csv?: { text: string; filename: string; count: number };
      /** Set by the erase only: how many orders were anonymised. */
      erasedOrders?: number;
    }
  | {
      success: false;
      message: string;
      code: "VALIDATION_FAILED" | "VERSION_CONFLICT" | "NOT_FOUND" | "ERROR";
      fieldErrors?: Record<string, string[]>;
    };
