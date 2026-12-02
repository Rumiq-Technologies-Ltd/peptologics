import "server-only";

import { MESSAGES } from "@/constants/messages";
import type { DiscountLine } from "@/features/discounts/types";
import type { RateLimitService } from "@/features/inquiry/services/rate-limit.service";
import type { ProductRepository } from "@/features/products/services/product.repository";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

import type { CodeCheckResult, DiscountService } from "./discount.service";

/**
 * The cart's "is this code worth anything on this cart" question (D48). The cart sends the typed
 * code and its lines (ids and quantities only). The server prices them from its own catalog,
 * rate-limits the caller, and answers with the figure or a plain "not valid". The submit
 * re-judges everything; this is a courtesy preview and never the authority.
 */

export interface CodeCheckInput {
  code: string;
  items: { productId: string; quantity: number }[];
}

export interface CodeCheckService {
  check(input: CodeCheckInput, clientKey: string): Promise<ServiceResult<CodeCheckResult>>;
}

export function createCodeCheckService({
  discounts,
  products,
  rateLimit,
}: {
  discounts: DiscountService;
  products: ProductRepository;
  rateLimit: RateLimitService;
}): CodeCheckService {
  return {
    async check(input, clientKey): Promise<ServiceResult<CodeCheckResult>> {
      const verdict = await rateLimit.checkDiscountCode(clientKey);

      if (!verdict.allowed) {
        return fail("RATE_LIMITED", MESSAGES.inquiry.rateLimited, {
          retryAfterSeconds: verdict.retryAfterSeconds,
        });
      }

      try {
        const catalog = await products.findByIds(input.items.map((item) => item.productId));
        const byId = new Map(catalog.map((product) => [product.id, product]));
        const lines: DiscountLine[] = [];

        for (const item of input.items) {
          const product = byId.get(item.productId);
          // An archived or unknown product is left out of the preview; the submit refuses it.
          if (!product) continue;

          lines.push({
            productId: product.id,
            productName: product.name,
            strengthMg: product.strengthMg,
            quantity: item.quantity,
            unitPriceCents: product.priceCents,
            subtotalCents: product.priceCents * item.quantity,
          });
        }

        return ok(await discounts.checkCode(input.code, lines));
      } catch (error) {
        logger.error("discount_code_check_failed", { error });
        return fail("UNEXPECTED", MESSAGES.inquiry.failed);
      }
    },
  };
}
