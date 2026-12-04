import "server-only";

import { reportSubjectName } from "@/features/admin/activity/utils/activityLabels";
import { getDiscountAdmin } from "@/features/admin/discounts/services/container.server";
import { discountTitle } from "@/features/admin/discounts/utils/discountDisplay";
import { COA_LABS, type CoaLabId } from "@/features/coa/constants/labs";
import { formatStrength } from "@/utils/formatStrength";
import { getProductAdmin } from "@/features/admin/products/services/container.server";

import {
  createDynamoActivityNameRepository,
  createDynamoActivityRepository,
} from "./activity.repository.dynamodb";
import { createActivityService, type ActivityService } from "./activity.service";

let service: ActivityService | undefined;

/** The activity log service, built once per server instance (DynamoDB only, D35). */
export function getActivityService(): ActivityService {
  service ??= createActivityService({
    repository: createDynamoActivityRepository(),
    productNames: async () => {
      const products = await getProductAdmin().products.list();
      // With the strength, because two products can share a name ("PL3 10 mg", "PL3 30 mg").
      return new Map(
        products.map((product) => [
          product.id,
          `${product.name} ${formatStrength(product.strength, product.strengthUnit)}`,
        ]),
      );
    },
    reportNames: async (targets) => {
      const reports = targets.flatMap((target) => {
        const [productId, reportId] = target.split("#");
        return productId && reportId ? [{ productId, reportId }] : [];
      });
      const labels = await createDynamoActivityNameRepository().getReportLabels(reports);
      const names = new Map<string, string>();
      for (const [key, label] of labels) {
        const lab = label.labId ? COA_LABS[label.labId as CoaLabId]?.shortName : undefined;
        // A report with no lab or code is another company's: it gets a plain phrase, not an id.
        names.set(key, reportSubjectName(lab, label.reportCode));
      }
      return names;
    },
    discountNames: async () => {
      const discounts = await getDiscountAdmin().list();
      return new Map(discounts.map((discount) => [discount.id, discountTitle(discount)]));
    },
  });
  return service;
}
