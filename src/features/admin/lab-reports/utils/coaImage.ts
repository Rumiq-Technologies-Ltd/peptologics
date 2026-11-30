import sharp from "sharp";

import { MAX_COA_IMAGE_BYTES, MAX_COA_IMAGE_SIDE } from "./coaRules";

/**
 * A scanned certificate, re-encoded as WebP (D42), as product photos are: the format is fixed
 * whatever the file claimed to be, the camera's rotation is applied, and EXIF and any hidden payload
 * are dropped. Unlike a product photo there is no shape rule: a scan is a page, not a square.
 */
const WEBP_QUALITY = 85;
const MAX_INPUT_PIXELS = MAX_COA_IMAGE_SIDE * MAX_COA_IMAGE_SIDE;
const SUPPORTED = new Set(["jpeg", "png", "webp"]);

export type CoaImageCheck = { ok: true; webp: Buffer } | { ok: false; message: string };

const TOO_BIG = {
  ok: false,
  message: `The image must be ${MAX_COA_IMAGE_SIDE} pixels or smaller on its longest side.`,
} as const;

export async function processCoaImage(input: Buffer): Promise<CoaImageCheck> {
  if (input.length === 0 || input.length > MAX_COA_IMAGE_BYTES) {
    return { ok: false, message: "The image must be 20 MB or smaller." };
  }

  try {
    // The header says what the file is and how big before any pixel is decoded.
    const meta = await sharp(input).metadata();
    if (!meta.format || !SUPPORTED.has(meta.format)) {
      return { ok: false, message: "Use a PDF, or a JPEG, PNG or WebP image." };
    }
    if (Math.max(meta.width ?? 0, meta.height ?? 0) > MAX_COA_IMAGE_SIDE) return TOO_BIG;

    // `rotate()` applies EXIF orientation first, so a sideways phone photo is measured upright.
    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .toBuffer({ resolveWithObject: true });
    if (Math.max(info.width, info.height) > MAX_COA_IMAGE_SIDE) return TOO_BIG;

    const webp = await sharp(data).webp({ quality: WEBP_QUALITY }).toBuffer();
    return { ok: true, webp };
  } catch {
    return { ok: false, message: "That file could not be read as an image." };
  }
}
