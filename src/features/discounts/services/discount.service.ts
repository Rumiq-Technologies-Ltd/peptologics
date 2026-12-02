import {
  discountDisplayCode,
  discountStatus,
  evaluateDiscount,
  minimumMessage,
  pickAnnouncement,
  pickBestApplication,
} from "@/features/discounts/utils/evaluate";
import { normalizeCouponCode } from "@/features/discounts/utils/code";
import type {
  Discount,
  DiscountApplication,
  DiscountLine,
  PublicAutomaticDiscount,
} from "@/features/discounts/types";
import type { DiscountNoticeKind } from "@/features/discounts/constants/notices";
import { logger } from "@/lib/logger";
import { formatCurrencyExact } from "@/utils/formatCurrency";

import { toDiscount } from "./discount.mapper";
import type { DiscountRepository } from "./discount.repository";

/**
 * What the public site asks of discounts: the strip, the badges, the cart's code check and the
 * inquiry's own judgement (D48, ADR-044). Never throws for a storage failure on the read paths:
 * a site that cannot read discounts shows none rather than breaking (the same rule as content).
 *
 * The server stays the judge: the inquiry runs `resolveForInquiry` against its own catalog read.
 */

export const CODE_NOT_VALID_MESSAGE = "That code is not valid.";

export interface PublicDiscountState {
  /** When this state was read. The cart preview judges automatic discounts as of this moment. */
  generatedAt: string;
  /** Text for the top strip, or null to show the shipping line. */
  announcement: string | null;
  /** Active automatic discounts, rules only. Never a code. */
  automatic: PublicAutomaticDiscount[];
}

export type CodeCheckResult =
  | {
      valid: true;
      label: string;
      displayCode: string;
      discountCents: number;
    }
  | { valid: false; message: string };

export interface InquiryDiscountResolution {
  /** The discount to apply, with the customer-use facts the transaction needs. */
  application: DiscountApplication | null;
  /** Why something the visitor expected did not apply; the sentence lives in the notices table. */
  notice: DiscountNoticeKind | null;
}

export interface DiscountService {
  getPublicState(now?: Date): Promise<PublicDiscountState>;
  checkCode(rawCode: string, lines: readonly DiscountLine[], now?: Date): Promise<CodeCheckResult>;
  resolveForInquiry(input: {
    rawCode: string | undefined;
    lines: readonly DiscountLine[];
    customerHash: string;
    now?: Date;
  }): Promise<InquiryDiscountResolution>;
}

function toPublicAutomatic(discount: Discount): PublicAutomaticDiscount {
  return {
    id: discount.id,
    kind: discount.kind,
    valueType: discount.valueType,
    value: discount.value,
    targets: discount.targets,
    minSpendCents: discount.minSpendCents,
    minItems: discount.minItems,
    startsAt: discount.startsAt,
    endsAt: discount.endsAt,
    label: discount.label,
  };
}

export function createDiscountService({
  repository,
}: {
  repository: DiscountRepository;
}): DiscountService {
  async function listAll(): Promise<Discount[]> {
    return (await repository.listItems()).map(toDiscount);
  }

  async function findByCode(rawCode: string): Promise<Discount | null> {
    const code = normalizeCouponCode(rawCode);
    if (code.length === 0) return null;
    const item = await repository.getItemByCode(code);
    const discount = item ? toDiscount(item) : null;
    return discount && discount.method === "code" && discount.code === code ? discount : null;
  }

  return {
    async getPublicState(now = new Date()): Promise<PublicDiscountState> {
      try {
        const all = await listAll();
        return {
          generatedAt: now.toISOString(),
          announcement: pickAnnouncement(all, now),
          automatic: all
            .filter((d) => d.method === "automatic" && discountStatus(d, now) === "active")
            .map(toPublicAutomatic),
        };
      } catch (error) {
        logger.warn("discounts_public_read_failed", { error });
        return { generatedAt: now.toISOString(), announcement: null, automatic: [] };
      }
    },

    async checkCode(rawCode, lines, now = new Date()): Promise<CodeCheckResult> {
      const invalid: CodeCheckResult = { valid: false, message: CODE_NOT_VALID_MESSAGE };

      const discount = await findByCode(rawCode);
      if (!discount) return invalid;

      const result = evaluateDiscount(discount, lines, now);

      if (!result.ok) {
        // Only a missing minimum is explained; every other reason stays generic so a code cannot
        // be probed for detail (D48).
        const detail = minimumMessage(result.rejection, discount.kind, formatCurrencyExact);
        return detail ? { valid: false, message: detail } : invalid;
      }

      return {
        valid: true,
        label: discount.label,
        displayCode: discountDisplayCode(discount),
        discountCents: result.application.amountCents,
      };
    },

    async resolveForInquiry({
      rawCode,
      lines,
      customerHash,
      now = new Date(),
    }): Promise<InquiryDiscountResolution> {
      const candidates: DiscountApplication[] = [];
      let notice: DiscountNoticeKind | null = null;

      const typed = rawCode && normalizeCouponCode(rawCode).length > 0 ? rawCode : null;
      const all = await listAll();
      const pool = all.filter((d) => d.method === "automatic");

      let codeDiscount: Discount | null = null;
      if (typed) {
        codeDiscount = await findByCode(typed);
        if (codeDiscount) pool.push(codeDiscount);
      }

      const oncePerCustomer = new Map<string, boolean>();
      for (const discount of pool) {
        if (discount.oncePerCustomer) {
          oncePerCustomer.set(
            discount.id,
            await repository.hasCustomerUsed(discount.id, customerHash),
          );
        }
      }

      for (const discount of pool) {
        const result = evaluateDiscount(discount, lines, now);
        const alreadyUsed = oncePerCustomer.get(discount.id) === true;

        if (result.ok && !alreadyUsed) {
          candidates.push(result.application);
        } else if (discount.id === codeDiscount?.id) {
          notice = alreadyUsed ? "code_used" : "code_invalid";
        }
      }

      if (typed && !codeDiscount) notice = "code_invalid";

      const best = pickBestApplication(candidates);

      // A valid code that lost to a better automatic discount is not an error, but say so.
      if (
        best &&
        codeDiscount &&
        !notice &&
        best.discount.id !== codeDiscount.id &&
        candidates.some((c) => c.discount.id === codeDiscount.id)
      ) {
        notice = "code_outbid";
      }

      return { application: best, notice };
    },
  };
}
