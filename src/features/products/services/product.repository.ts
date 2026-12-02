import type { Product, ProductListOptions } from "@/features/products/types/product";

/**
 * Database access for products. Fetch only, no business decisions. The DynamoDB
 * implementation is `product.repository.dynamodb.ts` (ADR-035).
 */
export interface ProductRepository {
  findActive(options?: ProductListOptions): Promise<Product[]>;
  findFeatured(limit: number): Promise<Product[]>;
  findBySlug(slug: string): Promise<Product | null>;
  findByIds(ids: readonly string[]): Promise<Product[]>;
  listActiveSlugs(): Promise<{ slug: string; updatedAt: string }[]>;
  /** The current slug of the product that once had `slug`, or null (D26). */
  findCurrentSlugForRetired(slug: string): Promise<string | null>;
}
