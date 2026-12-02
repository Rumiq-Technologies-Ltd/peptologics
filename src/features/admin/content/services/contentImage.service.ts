import { randomUUID } from "node:crypto";

import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { isAllowedImageType, MAX_IMAGE_BYTES } from "@/features/admin/products/utils/imageRules";
import {
  TICKET_LIFETIME_SECONDS,
  UPLOAD_KEY_PATTERN,
  UPLOAD_PREFIX,
  type UploadTicket,
} from "@/features/admin/products/services/productImage.service";
import { processContentImage } from "@/features/admin/content/utils/processContentImage";
import {
  CONTENT_IMAGE_FILE_PREFIX,
  CONTENT_IMAGE_PREFIX,
} from "@/features/content/utils/contentImageRules";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

/**
 * Picture upload for editable sections (D46). The same three steps as a product photo (presigned
 * PUT to `uploads/`, the browser sends it, the server checks and converts it), but the result is
 * stored as `products/content-<uuid>.webp`, so it is told apart from a product photo, and CloudFront
 * and the compute role already cover that prefix.
 */

const IMAGE_CACHE_CONTROL = "public, max-age=31536000, immutable";

export interface ContentImageDeps {
  client: S3Client;
  bucket: string;
  /** The public CloudFront address, no trailing slash. */
  baseUrl: string;
  newId?: () => string;
}

export interface ContentImageResult {
  imageUrl: string;
  key: string;
  width: number;
  height: number;
}

export interface ContentImageService {
  createUploadTicket(input: {
    contentType: string;
    size: number;
  }): Promise<ServiceResult<UploadTicket>>;
  finalizeUpload(key: string): Promise<ServiceResult<ContentImageResult>>;
}

export function createContentImageService({
  client,
  bucket,
  baseUrl,
  newId = randomUUID,
}: ContentImageDeps): ContentImageService {
  async function discard(key: string): Promise<void> {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } catch (error) {
      // `uploads/` expires after a day anyway.
      logger.warn("content_image_discard_failed", {
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  }

  return {
    async createUploadTicket({ contentType, size }) {
      if (!isAllowedImageType(contentType)) {
        return fail("VALIDATION_FAILED", "Use a JPEG, PNG or WebP picture.");
      }
      if (!Number.isInteger(size) || size <= 0 || size > MAX_IMAGE_BYTES) {
        return fail("VALIDATION_FAILED", "The picture must be 5 MB or smaller.");
      }

      const key = `${UPLOAD_PREFIX}${newId()}`;

      try {
        const url = await getSignedUrl(
          client,
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            ContentType: contentType,
            ContentLength: size,
          }),
          {
            expiresIn: TICKET_LIFETIME_SECONDS,
            signableHeaders: new Set(["content-type", "content-length"]),
          },
        );

        return ok({
          key,
          url,
          headers: { "Content-Type": contentType, "Content-Length": String(size) },
        });
      } catch (error) {
        logger.error("content_image_ticket_failed", {
          error: error instanceof Error ? error.name : "unknown",
        });
        return fail("UNEXPECTED", "Unable to start the upload. Please try again.");
      }
    },

    async finalizeUpload(key) {
      if (!UPLOAD_KEY_PATTERN.test(key)) {
        return fail("VALIDATION_FAILED", "That upload is not valid.");
      }

      try {
        const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        if (!head.ContentLength || head.ContentLength > MAX_IMAGE_BYTES) {
          await discard(key);
          return fail("VALIDATION_FAILED", "The picture must be 5 MB or smaller.");
        }

        const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        const bytes = Buffer.from((await object.Body?.transformToByteArray()) ?? []);

        const checked = await processContentImage(bytes);
        if (!checked.ok) {
          await discard(key);
          return fail("VALIDATION_FAILED", checked.message);
        }

        const imageKey = `${CONTENT_IMAGE_PREFIX}${CONTENT_IMAGE_FILE_PREFIX}${newId()}.webp`;
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: imageKey,
            Body: checked.webp,
            ContentType: "image/webp",
            CacheControl: IMAGE_CACHE_CONTROL,
          }),
        );
        await discard(key);

        return ok({
          imageUrl: `${baseUrl}/${imageKey}`,
          key: imageKey,
          width: checked.width,
          height: checked.height,
        });
      } catch (error) {
        logger.error("content_image_finalize_failed", {
          error: error instanceof Error ? error.name : "unknown",
        });
        return fail("UNEXPECTED", "Unable to process the picture. Please try again.");
      }
    },
  };
}
