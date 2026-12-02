import "server-only";

import {
  createContactService,
  type ContactService,
} from "@/features/contact/services/contact.service";
import {
  createInquiryService,
  type InquiryService,
} from "@/features/inquiry/services/inquiry.service";
import { createDynamoOrderRepository } from "@/features/inquiry/services/order.repository.dynamodb";
import { createDynamoRateLimitRepository } from "@/features/inquiry/services/rate-limit.repository.dynamodb";
import { createRateLimitService } from "@/features/inquiry/services/rate-limit.service";
import type { CoaRepository } from "@/features/coa/services/coa.repository";
import { createDynamoCoaRepository } from "@/features/coa/services/coa.repository.dynamodb";
import { createDynamoProductRepository } from "@/features/products/services/product.repository.dynamodb";
import {
  createProductService,
  type ProductService,
} from "@/features/products/services/product.service";
import {
  createDiscountService,
  type DiscountService,
} from "@/features/discounts/services/discount.service";
import { createDynamoDiscountRepository } from "@/features/discounts/services/discount.repository.dynamodb";
import {
  createCodeCheckService,
  type CodeCheckService,
} from "@/features/discounts/services/codeCheck.service";
import { NOTIFICATION_RETRY_ATTEMPTS } from "@/constants/business";
import { parseRecipients, sendEmail } from "@/lib/email";
import { customerConfirmationFrom, env, isEmailConfigured } from "@/lib/env";
import { withRetry } from "@/lib/resilience";
import { getContent } from "@/features/content/services/content.server";
import { getSettingsService } from "@/features/settings/services/settings.server";
import { createEmailService } from "@/services/email.service";
import { createDynamoNotificationRepository } from "@/services/notification.repository.dynamodb";
import { createNotificationService } from "@/services/notification.service";

/**
 * The composition root.
 *
 * The single place that decides which repository each service receives: the DynamoDB ones
 * (ADR-035). Services take their dependencies as arguments rather than importing them, which is
 * what makes them testable without mocking module resolution.
 *
 * Server-only: importing this from a Client Component is a build error, not a leak.
 */

export interface Container {
  products: ProductService;
  inquiries: InquiryService;
  /** Public discount reads and the cart's code check (D48). */
  discounts: DiscountService;
  /** The cart's typed-code check (D48). */
  codeCheck: CodeCheckService;
  contact: ContactService;
  /** Where `/lab-testing` reads COAs from: the lab-report items in DynamoDB (D42). */
  coa: CoaRepository;
}

let container: Container | undefined;

/**
 * Built once per function instance and reused. Nothing here holds per-request state, and one
 * instance serves many concurrent requests, so rebuilding per request would gain nothing.
 */
export function getContainer(): Container {
  container ??= buildContainer();
  return container;
}

/** The repositories every service shares: all DynamoDB (ADR-035). */
function createRepositories() {
  return {
    products: createDynamoProductRepository(),
    orders: createDynamoOrderRepository(),
    rateLimit: createDynamoRateLimitRepository(),
    notifications: createDynamoNotificationRepository(),
    coa: createDynamoCoaRepository(),
  };
}

/** Settings that the email and form services read on each use (D50). Each call never throws. */
async function getReplyContext(): Promise<{ contactEmail?: string; replyTimeNote?: string }> {
  const { contactEmail, replyTimeNote } = await getSettingsService().getPublic();
  return { contactEmail, replyTimeNote };
}

/** The Owner-editable research-use-only notice, for emails (D46). Never throws: the default stands in. */
async function getComplianceNotice(): Promise<string> {
  return (await getContent("compliance/notices")).long;
}

function buildContainer(): Container {
  const repositories = createRepositories();
  const productRepository = repositories.products;

  const rateLimit = createRateLimitService({ repository: repositories.rateLimit });
  const discounts = createDiscountService({ repository: createDynamoDiscountRepository() });

  const notifications = createNotificationService({
    email: createEmailService({
      getComplianceNotice,
      getRecipients: () => getSettingsService().getRecipients(),
      getReplyContext,
    }),
    repository: repositories.notifications,
  });

  return {
    products: createProductService({ repository: productRepository }),
    coa: repositories.coa,
    discounts,
    codeCheck: createCodeCheckService({ discounts, products: productRepository, rateLimit }),

    inquiries: createInquiryService({
      orders: repositories.orders,
      // The catalog read is the price authority, so the inquiry service reads it
      // through the same repository the catalog pages use — one source of prices.
      products: productRepository,
      rateLimit,
      notifications,
      discounts,
      getPause: () => getSettingsService().getPause(),
    }),

    // Email only, nothing stored (D33). Shares the transport, retry budget and rate-limit
    // repository with the inquiry flow, so there is one pipeline, not two.
    contact: createContactService({
      rateLimit,
      sendMessage: (message) =>
        withRetry(() => sendEmail(message), {
          attempts: NOTIFICATION_RETRY_ATTEMPTS,
          operationName: "email.sendContact",
        }),
      getComplianceNotice,
      getRecipients: () => getSettingsService().getRecipients(),
      getReplyContext,
      getPause: () => getSettingsService().getPause(),
      config: {
        configured: isEmailConfigured,
        companyFrom: env.INQUIRY_NOTIFICATION_FROM ?? "",
        companyTo: parseRecipients(env.INQUIRY_NOTIFICATION_TO ?? ""),
        visitorFrom: customerConfirmationFrom,
      },
    }),
  };
}
