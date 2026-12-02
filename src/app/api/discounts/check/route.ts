import { z } from "zod";

import { MAX_DISTINCT_LINES } from "@/constants/business";
import { inquiryItemSchema } from "@/lib/validations/inquiry.schema";
import { GENERIC_ERROR_MESSAGE } from "@/lib/errors";
import { jsonFail, jsonFromServiceFailure, jsonOk } from "@/lib/http/responses";
import { logger } from "@/lib/logger";
import { getClientIp } from "@/lib/security/clientIp";
import { hashIp, isSameOrigin } from "@/lib/security/request";
import { getContainer } from "@/services/container";

/**
 * POST /api/discounts/check: what is this typed code worth on this cart (D48).
 *
 * Thin like every handler: same-origin, validate, call the service, map the result. Codes are
 * private, so the answer for an unknown, expired, turned-off or used-up code is one generic
 * "not valid"; only a missing minimum is explained. Rate-limited per hashed IP.
 */

const bodySchema = z.object({
  code: z.string().max(80),
  items: z.array(inquiryItemSchema).min(1).max(MAX_DISTINCT_LINES),
});

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return jsonFail("This request was not accepted.", { status: 403, code: "FORBIDDEN" });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return jsonFail("We could not read that request.", { status: 400, code: "VALIDATION_FAILED" });
  }

  const parsed = bodySchema.safeParse(body);

  if (!parsed.success) {
    return jsonFail("That request was not valid.", { status: 422, code: "VALIDATION_FAILED" });
  }

  try {
    const result = await getContainer().codeCheck.check(parsed.data, hashIp(getClientIp(request)));

    if (!result.success) return jsonFromServiceFailure(result);

    return jsonOk(result.data, result.data.valid ? "Code applied." : result.data.message);
  } catch (error) {
    logger.error("api_discount_check_unhandled", { error });
    return jsonFail(GENERIC_ERROR_MESSAGE, { status: 500, code: "UNEXPECTED" });
  }
}
