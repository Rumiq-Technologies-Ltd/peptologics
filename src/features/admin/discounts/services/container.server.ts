import "server-only";

import { getDiscountRepository } from "@/features/discounts/services/discount.server";

import { createDiscountAdminService, type DiscountAdminService } from "./discountAdmin.service";

/** Wires the admin discount service once per server instance. The admin runs on DynamoDB only (D35). */
let service: DiscountAdminService | undefined;

export function getDiscountAdmin(): DiscountAdminService {
  service ??= createDiscountAdminService({ repository: getDiscountRepository() });
  return service;
}
