import { COA_ENTRIES, type CoaEntry } from "@/features/coa/constants/coaReports";
import type { Product } from "@/features/products/types/product";

/**
 * Where `/lab-testing` reads the published COAs from (D42). Both implementations hand back the
 * same shape, keyed by product slug, so the library's rendering never knows which one it got.
 *
 * - Supabase mode (production today): `coaReports.ts`, exactly as before.
 * - DynamoDB mode: the lab-report items the admin manages (`coa.repository.dynamodb.ts`).
 */
export interface CoaRepository {
  /** The COA entry for each of these products that has one, keyed by slug. */
  getEntriesBySlug(
    products: readonly Pick<Product, "id" | "slug">[],
  ): Promise<Record<string, CoaEntry>>;
}

/** The code-file source: `coaReports.ts`. Kept until Stage 4 as the Supabase-mode source and the seed. */
export function createCodeCoaRepository(): CoaRepository {
  return {
    async getEntriesBySlug(): Promise<Record<string, CoaEntry>> {
      return { ...COA_ENTRIES };
    },
  };
}
