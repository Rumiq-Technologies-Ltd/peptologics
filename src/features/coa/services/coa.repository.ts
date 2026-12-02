import type { CoaEntry } from "@/features/coa/constants/coaEntry";
import type { Product } from "@/features/products/types/product";

/**
 * Where `/lab-testing` reads the published COAs from (D42): the lab-report items the admin
 * manages in DynamoDB (`coa.repository.dynamodb.ts`). Returns entries keyed by product slug, so
 * the library's rendering never knows how they are stored.
 */
export interface CoaRepository {
  /** The COA entry for each of these products that has one, keyed by slug. */
  getEntriesBySlug(
    products: readonly Pick<Product, "id" | "slug">[],
  ): Promise<Record<string, CoaEntry>>;
}
