import sharp from "sharp";

import {
  MAX_CONTENT_ASPECT_RATIO,
  MAX_CONTENT_IMAGE_SIDE,
  MIN_CONTENT_ASPECT_RATIO,
  MIN_CONTENT_IMAGE_SIDE,
  OUTPUT_CONTENT_IMAGE_SIDE,
} from "@/features/content/utils/contentImageRules";
import { MAX_IMAGE_BYTES } from "@/features/admin/products/utils/imageRules";

/**
 * Checks and converts a picture for an editable section (D46). Same discipline as a product photo:
 * decoded and re-encoded as a WebP, so the site only serves bytes it produced, with the camera's
 * rotation applied and metadata dropped. Unlike a product photo it may be portrait or landscape.
 */

const WEBP_QUALITY = 85;
const MAX_INPUT_PIXELS = MAX_CONTENT_IMAGE_SIDE * MAX_CONTENT_IMAGE_SIDE;
const FORMATS = new Set(["jpeg", "png", "webp"]);

const SIDE_MESSAGE = `The picture must be between ${MIN_CONTENT_IMAGE_SIDE} and ${MAX_CONTENT_IMAGE_SIDE} pixels on each side.`;

export type ContentImageCheck =
  { ok: true; webp: Buffer; width: number; height: number } | { ok: false; message: string };

function sidesOk(width: number, height: number): boolean {
  return (
    Math.min(width, height) >= MIN_CONTENT_IMAGE_SIDE &&
    Math.max(width, height) <= MAX_CONTENT_IMAGE_SIDE
  );
}

export async function processContentImage(input: Buffer): Promise<ContentImageCheck> {
  if (input.length === 0 || input.length > MAX_IMAGE_BYTES) {
    return { ok: false, message: "The picture must be 5 MB or smaller." };
  }

  try {
    const meta = await sharp(input).metadata();
    if (!meta.format || !FORMATS.has(meta.format)) {
      return { ok: false, message: "Use a JPEG, PNG or WebP picture." };
    }
    if (!sidesOk(meta.width ?? 0, meta.height ?? 0)) return { ok: false, message: SIDE_MESSAGE };

    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .toBuffer({ resolveWithObject: true });
    if (!sidesOk(info.width, info.height)) return { ok: false, message: SIDE_MESSAGE };

    const ratio = info.width / info.height;
    if (ratio < MIN_CONTENT_ASPECT_RATIO || ratio > MAX_CONTENT_ASPECT_RATIO) {
      return {
        ok: false,
        message: "The picture is too wide or too tall. Use one closer to square.",
      };
    }

    const { data: webp, info: out } = await sharp(data)
      .resize({
        width: OUTPUT_CONTENT_IMAGE_SIDE,
        height: OUTPUT_CONTENT_IMAGE_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });

    return { ok: true, webp, width: out.width, height: out.height };
  } catch {
    return { ok: false, message: "That file could not be read as a picture." };
  }
}
