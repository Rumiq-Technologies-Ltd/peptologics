import "server-only";

import { cache } from "react";

import { createDynamoDiscountRepository } from "./discount.repository.dynamodb";
import type { DiscountRepository } from "./discount.repository";
import {
  createDiscountService,
  type DiscountService,
  type PublicDiscountState,
} from "./discount.service";

/** The public pages' way in. One Query per request, shared through React's request cache. */

let repository: DiscountRepository | undefined;

export function getDiscountRepository(): DiscountRepository {
  repository ??= createDynamoDiscountRepository();
  return repository;
}

let service: DiscountService | undefined;

export function getDiscountService(): DiscountService {
  service ??= createDiscountService({ repository: getDiscountRepository() });
  return service;
}

/** The strip's announcement and the automatic discounts. Empty on any failure. */
export const getPublicDiscounts = cache((): Promise<PublicDiscountState> =>
  getDiscountService().getPublicState(),
);
