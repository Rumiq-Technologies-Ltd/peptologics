import "server-only";

import type { CatalogChoice } from "@/features/admin/discounts/utils/discountForm";
import { buildCatalogChoices } from "@/features/admin/discounts/utils/discountForm";
import type { CatalogItemRef } from "@/features/discounts/utils/evaluate";
import { getContainer } from "@/services/container";

/**
 * The active catalog as the Discounts screens need it: grouped choices for the picker, and plain
 * references for the "no product named X any more" warning. Read from the public catalog service,
 * so a retired product is neither offered nor counted as a match.
 */
export async function loadCatalogForDiscounts(): Promise<{
  choices: CatalogChoice[];
  refs: CatalogItemRef[];
}> {
  const result = await getContainer().products.listActive();
  if (!result.success) throw new Error(result.message);

  return {
    choices: buildCatalogChoices(result.data),
    refs: result.data.map((product) => ({ id: product.id, name: product.name })),
  };
}

export async function loadCatalogChoices(): Promise<CatalogChoice[]> {
  return (await loadCatalogForDiscounts()).choices;
}
