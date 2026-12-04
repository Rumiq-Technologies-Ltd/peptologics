import { contentSubject } from "@/features/admin/activity/utils/activityLabels";
import type { AdminCustomerSummary, CustomerListQuery } from "@/features/admin/customers/types";
import { discountTitle } from "@/features/admin/discounts/utils/discountDisplay";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import type { CoaReportMatch } from "@/features/admin/lab-reports/types";
import { typedOrderNumber } from "@/features/admin/orders/utils/orderList";
import { SECTIONS, type SectionId } from "@/features/content/constants/registry";
import { discountDisplayCode } from "@/features/discounts/utils/evaluate";
import type { AdminRole } from "@/lib/admin/roles";
import { roleSatisfies } from "@/lib/admin/roles";
import { logger } from "@/lib/logger";
import { formatStrength } from "@/utils/formatStrength";

import type { SearchGroup, SearchGroupType, SearchOutcome, SearchResult } from "../types";

/**
 * The admin search (D51 phase 9). Read only: one read per group, no scan, no new index, nothing
 * cached. Which groups a role may search is decided first, from the role alone, and a group that
 * is not allowed never runs its read. The browser's own filtering is only for display.
 */

/** Results per group. */
export const RESULTS_PER_GROUP = 5;

export interface SearchProduct {
  id: string;
  name: string;
  slug: string;
  strength: number;
  strengthUnit: string;
  status: string;
}

export interface SearchDeps {
  products(): Promise<SearchProduct[]>;
  customers(query: CustomerListQuery): Promise<{ customers: AdminCustomerSummary[] }>;
  reports(term: string): Promise<CoaReportMatch[]>;
  discounts(): Promise<AdminDiscount[]>;
}

export interface SearchService {
  search(role: AdminRole, term: string): Promise<SearchOutcome>;
}

/** The groups a role may search, in display order. The only place the rule lives. */
export function allowedGroups(role: AdminRole): SearchGroupType[] {
  const shared: SearchGroupType[] = ["orders", "products", "customers", "content"];
  return roleSatisfies(role, "owner") ? [...shared, "lab-reports", "discounts"] : shared;
}

const LABELS: Record<SearchGroupType, string> = {
  orders: "Orders",
  products: "Products",
  customers: "Customers",
  "lab-reports": "Lab reports",
  discounts: "Discounts",
  content: "Content",
};

const matches = (needle: string, ...fields: (string | null | undefined)[]): boolean =>
  fields.some((field) => field?.toLowerCase().includes(needle));

function productName(product: Pick<SearchProduct, "name" | "strength" | "strengthUnit">): string {
  return `${product.name} ${formatStrength(product.strength, product.strengthUnit as "mg" | "ml")}`;
}

/** An exact order number opens its page; the page itself does the lookup and its own not-found. */
function orderResults(term: string): SearchResult[] {
  const number = typedOrderNumber(term);
  return number
    ? [
        {
          id: number,
          title: `Order ${number}`,
          subtitle: "Open this order",
          href: `/admin/orders/${number}`,
        },
      ]
    : [];
}

function contentResults(role: AdminRole, needle: string): SearchResult[] {
  return (Object.keys(SECTIONS) as SectionId[])
    .filter((id) => roleSatisfies(role, SECTIONS[id].access))
    .filter((id) =>
      matches(needle, SECTIONS[id].label, SECTIONS[id].description, contentSubject(id)),
    )
    .map((id) => ({
      id,
      title: contentSubject(id) ?? SECTIONS[id].label,
      subtitle: SECTIONS[id].description,
      href: `/admin/content/${id}`,
    }));
}

export function createSearchService(deps: SearchDeps): SearchService {
  /** Runs one group's read; a failure drops the group and is logged by its name only. */
  async function guarded(
    type: SearchGroupType,
    read: () => Promise<SearchResult[]>,
  ): Promise<SearchGroup | null | "failed"> {
    try {
      const results = (await read()).slice(0, RESULTS_PER_GROUP);
      return results.length > 0 ? { type, label: LABELS[type], results } : null;
    } catch {
      // Only the group is logged: never the text typed or what was found.
      logger.warn("admin_search_group_failed", { group: type });
      return "failed";
    }
  }

  return {
    async search(role, term) {
      const needle = term.trim().toLowerCase();
      const groups = allowedGroups(role);

      const readers: Record<SearchGroupType, () => Promise<SearchResult[]>> = {
        orders: async () => orderResults(term),
        content: async () => contentResults(role, needle),
        products: async () =>
          (await deps.products())
            .filter((p) => matches(needle, p.name, p.slug))
            .map((p) => ({
              id: p.id,
              title: productName(p),
              subtitle: p.status === "archived" ? "Archived" : p.slug,
              href: `/admin/products/${p.id}`,
            })),
        customers: async () =>
          (
            await deps.customers({ search: term, sort: "last", tag: "", includeHiddenOnly: false })
          ).customers.map((c) => ({
            id: c.id,
            title: c.name,
            subtitle: c.email,
            href: `/admin/customers/${c.id}`,
          })),
        "lab-reports": async () =>
          (await deps.reports(term)).map(({ report, product, labName }) => ({
            id: report.id,
            title: [labName, report.reportCode].filter(Boolean).join(" ") || "Other company report",
            subtitle: `${productName(product)}${report.lot ? ` · lot ${report.lot}` : ""}`,
            href: `/admin/lab-reports/${product.id}`,
          })),
        discounts: async () =>
          (await deps.discounts())
            .filter((d) => matches(needle, d.label, d.code, discountDisplayCode(d)))
            .map((d) => ({
              id: d.id,
              title: discountTitle(d),
              subtitle: d.method === "code" ? d.label : "Automatic",
              href: `/admin/discounts/${d.id}`,
            })),
      };

      // Only the groups this role may search are read; the rest never run.
      const settled = await Promise.all(groups.map((type) => guarded(type, readers[type])));

      return {
        success: true,
        groups: settled.filter(
          (group): group is SearchGroup => group !== null && group !== "failed",
        ),
        partial: settled.includes("failed"),
      } satisfies SearchOutcome;
    },
  };
}
