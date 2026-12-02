import "server-only";

import { getContentRepository } from "@/features/content/services/content.server";
import { getPublicSettings } from "@/features/settings/services/settings.server";
import { getS3Client } from "@/lib/aws/s3.server";
import { env } from "@/lib/env";

import { createContentAdminService, type ContentAdminService } from "./contentAdmin.service";
import { createContentImageService, type ContentImageService } from "./contentImage.service";

/** Wires the admin content services once per server instance. The admin runs on DynamoDB only (D35). */
interface ContentAdminContainer {
  content: ContentAdminService;
  /** Null when no media bucket is configured: picture upload is then off. */
  images: ContentImageService | null;
}

let container: ContentAdminContainer | undefined;

export function getContentAdmin(): ContentAdminContainer {
  if (container) return container;

  const images =
    env.NEXT_PUBLIC_MEDIA_BUCKET_NAME && env.NEXT_PUBLIC_MEDIA_BASE_URL
      ? createContentImageService({
          client: getS3Client(),
          bucket: env.NEXT_PUBLIC_MEDIA_BUCKET_NAME,
          baseUrl: env.NEXT_PUBLIC_MEDIA_BASE_URL,
        })
      : null;

  container = {
    content: createContentAdminService({
      repository: getContentRepository(),
      getContext: async () => ({ minimumAge: (await getPublicSettings()).minimumAge }),
    }),
    images,
  };
  return container;
}
