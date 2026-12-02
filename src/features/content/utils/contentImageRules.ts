/**
 * Rules for a picture inside an editable section (D46), with nothing server-only in them, so the
 * form and the server read the same numbers. Unlike a product photo these may be portrait or
 * landscape: the home standards picture is a portrait certificate.
 */

export const CONTENT_IMAGE_PREFIX = "products/";
/** Distinguishes a section picture from a product photo in the media bucket. */
export const CONTENT_IMAGE_FILE_PREFIX = "content-";
export const MIN_CONTENT_IMAGE_SIDE = 400;
export const MAX_CONTENT_IMAGE_SIDE = 4000;
export const OUTPUT_CONTENT_IMAGE_SIDE = 1600;
/** Width divided by height. */
export const MIN_CONTENT_ASPECT_RATIO = 0.5;
export const MAX_CONTENT_ASPECT_RATIO = 2;

const SITE_FILE = /^\/coa\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MEDIA_FILE = /^content-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

/**
 * Whether a section's picture address may be stored: a site path under `/coa/` (the picture that
 * ships today) or `<media>/products/content-<uuid>.webp` made by the upload flow. Not another
 * host, not `//host/...`, not a nested path.
 */
export function isContentImageReference(value: string, mediaBaseUrl: string | undefined): boolean {
  if (value.startsWith("/")) return SITE_FILE.test(value);

  if (!mediaBaseUrl) return false;
  const prefix = `${mediaBaseUrl}/${CONTENT_IMAGE_PREFIX}`;
  return value.startsWith(prefix) && MEDIA_FILE.test(value.slice(prefix.length));
}
