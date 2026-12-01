import "server-only";

import { createCoaFileService, type CoaFileService } from "./coaFile.service";
import { createCoaAdminService, type CoaAdminService } from "./coaAdmin.service";
import { createDynamoCoaAdminRepository } from "./coaAdmin.repository.dynamodb";
import { getS3Client } from "@/lib/aws/s3.server";
import { env } from "@/lib/env";

/**
 * Wires the admin lab-report services once per server instance. The admin runs on DynamoDB only
 * (D35), so there is no Supabase variant to choose.
 */
interface CoaAdminContainer {
  reports: CoaAdminService;
  /** Null when no media bucket is configured: file upload is then off. */
  files: CoaFileService | null;
}

let container: CoaAdminContainer | undefined;

export function getCoaAdmin(): CoaAdminContainer {
  if (container) return container;

  const files =
    env.NEXT_PUBLIC_MEDIA_BUCKET_NAME && env.NEXT_PUBLIC_MEDIA_BASE_URL
      ? createCoaFileService({
          client: getS3Client(),
          bucket: env.NEXT_PUBLIC_MEDIA_BUCKET_NAME,
          baseUrl: env.NEXT_PUBLIC_MEDIA_BASE_URL,
        })
      : null;

  container = {
    reports: createCoaAdminService({ repository: createDynamoCoaAdminRepository() }),
    files,
  };
  return container;
}
