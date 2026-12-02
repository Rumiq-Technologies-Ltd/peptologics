import "server-only";

import type { CatalogChoice } from "@/features/admin/discounts/utils/discountForm";
import { getContainer } from "@/services/container";

/**
 * The products a discount can cover, grouped by name with their strengths: the picker's choices.
 * Read from the public catalog service, so a retired product is not offered.
 */
export async function loadCatalogChoices(): Promise<CatalogChoice[]> {
  const result = await getContainer().products.listActive();
  if (!result.success) throw new Error(result.message);

  const byName = new Map<string, CatalogChoice>();

  for (const product of result.data) {
    const key = product.name.toLowerCase();
    const choice = byName.get(key) ?? {
      name: product.name,
      unit: product.strengthUnit,
      strengths: [],
    };
    if (!choice.strengths.includes(product.strengthMg)) choice.strengths.push(product.strengthMg);
    byName.set(key, choice);
  }

  return [...byName.values()]
    .map((choice) => ({ ...choice, strengths: [...choice.strengths].sort((a, b) => a - b) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
