import "server-only";

import { getCustomerAdmin } from "@/features/admin/customers/services/container.server";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { getCoaAdmin } from "@/features/admin/lab-reports/services/container.server";
import { getProductAdmin } from "@/features/admin/products/services/container.server";

import { createSearchService, type SearchService } from "./search.service";

/**
 * The search service. The reads are built on each call and nothing is kept between calls, so no
 * customer or order data stays in server memory.
 */
export function getSearchService(): SearchService {
  return createSearchService({
    products: async () => {
      const products = await getProductAdmin().products.list();
      return products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        strength: p.strength,
        strengthUnit: p.strengthUnit,
        status: p.status,
      }));
    },
    customers: (query) => getCustomerAdmin().list(query),
    reports: (term) => getCoaAdmin().reports.searchReports(term),
    discounts: () => getDiscountAdmin().list(),
  });
}
