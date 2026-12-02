import "server-only";

import { env } from "@/lib/env";

/**
 * Whether the inquiry write path has what it needs to run, for the health endpoint.
 *
 * DynamoDB needs nothing beyond the table name, which `env.ts` already refuses to boot
 * without; the credentials come from the IAM role and are exercised by the health route's real
 * catalog read.
 */
export function isInquiryWriteStoreAvailable(): boolean {
  return Boolean(env.DYNAMODB_TABLE_NAME);
}
