import type { AdminCoaReport } from "@/features/admin/lab-reports/types";

/** What every lab-report server action returns to the form or list. Plain data, safe for the browser. */
export type CoaActionResult =
  | { success: true; message: string; report?: AdminCoaReport }
  | {
      success: false;
      message: string;
      code: "VALIDATION_FAILED" | "VERSION_CONFLICT" | "NOT_FOUND" | "ERROR";
      fieldErrors?: Record<string, string[]>;
    };
