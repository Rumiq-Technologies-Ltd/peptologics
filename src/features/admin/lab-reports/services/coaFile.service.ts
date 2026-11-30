import { randomUUID } from "node:crypto";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import {
  TICKET_LIFETIME_SECONDS,
  UPLOAD_KEY_PATTERN,
  UPLOAD_PREFIX,
  type UploadTicket,
} from "@/features/admin/products/services/productImage.service";
import { processCoaImage } from "@/features/admin/lab-reports/utils/coaImage";
import {
  COA_PREFIX,
  hasPdfSignature,
  isCoaUploadType,
  maxBytesFor,
  MAX_COA_IMAGE_BYTES,
  MAX_PDF_BYTES,
} from "@/features/admin/lab-reports/utils/coaRules";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

/**
 * Lab-report file upload (D42), the product-image flow with a different last step.
 *
 * 1. `createUploadTicket`: a presigned PUT to `uploads/<uuid>` for exactly the declared type and size.
 * 2. The browser PUTs the file straight to S3.
 * 3. `finalizeUpload`: reads the object and checks it by its bytes.
 *    - A PDF must start with `%PDF-`, be at most 10 MB and have been uploaded as `application/pdf`.
 *      It is stored unchanged as `coa/<uuid>.pdf`.
 *    - An image (JPEG, PNG, WebP; at most 20 MB and 4000 px) is re-encoded to `coa/<uuid>.webp`.
 *    - Anything else is refused. The upload is deleted either way.
 *
 * Only `coa/*` is served (through CloudFront), so an unchecked upload is never public.
 */

/** A year, and `immutable`: a replaced file gets a new key, so nothing is ever purged. */
const FILE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const PDF_TYPE = "application/pdf";
const TYPE_MESSAGE = "Use a PDF, or a JPEG, PNG or WebP image.";

export interface CoaFileDeps {
  client: S3Client;
  bucket: string;
  /** The public CloudFront address, no trailing slash. */
  baseUrl: string;
  newId?: () => string;
}

export interface CoaFileService {
  createUploadTicket(input: {
    contentType: string;
    size: number;
  }): Promise<ServiceResult<UploadTicket>>;
  finalizeUpload(key: string): Promise<ServiceResult<{ fileUrl: string; key: string }>>;
}

export function createCoaFileService({
  client,
  bucket,
  baseUrl,
  newId = randomUUID,
}: CoaFileDeps): CoaFileService {
  async function discard(key: string): Promise<void> {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } catch (error) {
      // The bucket expires `uploads/` after a day anyway, so a failed delete is not an error.
      logger.warn("coa_file_discard_failed", {
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  }

  async function store(
    body: Buffer,
    extension: "pdf" | "webp",
    contentType: string,
  ): Promise<{ fileUrl: string; key: string }> {
    const key = `${COA_PREFIX}${newId()}.${extension}`;
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: FILE_CACHE_CONTROL,
      }),
    );
    return { fileUrl: `${baseUrl}/${key}`, key };
  }

  return {
    async createUploadTicket({ contentType, size }): Promise<ServiceResult<UploadTicket>> {
      if (!isCoaUploadType(contentType)) return fail("VALIDATION_FAILED", TYPE_MESSAGE);

      if (!Number.isInteger(size) || size <= 0 || size > maxBytesFor(contentType)) {
        return fail(
          "VALIDATION_FAILED",
          contentType === PDF_TYPE
            ? "A PDF must be 10 MB or smaller."
            : "An image must be 20 MB or smaller.",
        );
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
            // Signing these makes S3 refuse a different type or size than was approved here.
            signableHeaders: new Set(["content-type", "content-length"]),
          },
        );

        return ok({
          key,
          url,
          headers: { "Content-Type": contentType, "Content-Length": String(size) },
        });
      } catch (error) {
        logger.error("coa_file_ticket_failed", {
          error: error instanceof Error ? error.name : "unknown",
        });
        return fail("UNEXPECTED", "Unable to start the upload. Please try again.");
      }
    },

    async finalizeUpload(key): Promise<ServiceResult<{ fileUrl: string; key: string }>> {
      // The key comes from the browser: only an upload this service could have issued is read.
      if (!UPLOAD_KEY_PATTERN.test(key))
        return fail("VALIDATION_FAILED", "That upload is not valid.");

      try {
        const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        const size = head.ContentLength ?? 0;
        if (size <= 0 || size > MAX_COA_IMAGE_BYTES) {
          await discard(key);
          return fail("VALIDATION_FAILED", "That file is too large.");
        }

        const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        const bytes = Buffer.from((await object.Body?.transformToByteArray()) ?? []);

        if (hasPdfSignature(bytes)) {
          // The declared type was signed into the ticket, so S3 recorded exactly what was approved.
          if (head.ContentType !== PDF_TYPE || bytes.length > MAX_PDF_BYTES) {
            await discard(key);
            return fail(
              "VALIDATION_FAILED",
              bytes.length > MAX_PDF_BYTES ? "A PDF must be 10 MB or smaller." : TYPE_MESSAGE,
            );
          }

          const stored = await store(bytes, "pdf", PDF_TYPE);
          await discard(key);
          return ok(stored);
        }

        const checked = await processCoaImage(bytes);
        if (!checked.ok) {
          await discard(key);
          return fail("VALIDATION_FAILED", checked.message);
        }

        const stored = await store(checked.webp, "webp", "image/webp");
        await discard(key);
        return ok(stored);
      } catch (error) {
        logger.error("coa_file_finalize_failed", {
          error: error instanceof Error ? error.name : "unknown",
        });
        return fail("UNEXPECTED", "Unable to process the file. Please try again.");
      }
    },
  };
}
