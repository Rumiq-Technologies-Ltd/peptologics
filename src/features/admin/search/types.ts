/** What the admin search returns. Plain data, safe to hand to the browser. */

export type SearchGroupType =
  "orders" | "products" | "customers" | "lab-reports" | "discounts" | "content";

export interface SearchResult {
  /** Stable within its group, for list keys. */
  id: string;
  title: string;
  subtitle: string | null;
  /** The admin page the result opens. */
  href: string;
}

export interface SearchGroup {
  type: SearchGroupType;
  label: string;
  results: SearchResult[];
}

export type SearchOutcome =
  | {
      success: true;
      groups: SearchGroup[];
      /** True when a read failed and its group is missing from `groups`. */
      partial: boolean;
    }
  | { success: false; message: string };
