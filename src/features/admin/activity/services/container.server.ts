import "server-only";

import { getProductAdmin } from "@/features/admin/products/services/container.server";

import { createDynamoActivityRepository } from "./activity.repository.dynamodb";
import { createActivityService, type ActivityService } from "./activity.service";

let service: ActivityService | undefined;

/** The activity log service, built once per server instance (DynamoDB only, D35). */
export function getActivityService(): ActivityService {
  service ??= createActivityService({
    repository: createDynamoActivityRepository(),
    productNames: async () => {
      const products = await getProductAdmin().products.list();
      return new Map(products.map((product) => [product.id, product.name]));
    },
  });
  return service;
}
