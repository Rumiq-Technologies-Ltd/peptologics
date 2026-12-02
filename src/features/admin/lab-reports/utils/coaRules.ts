import type { CoaLabId } from "@/features/coa/constants/labs";

/**
 * Lab-report rules (D18–D31, D42), with nothing server-only in them, so the admin form in the
 * browser and the service on the server read the same numbers. The server is the check that counts.
 */

/**
 * The format each laboratory's own report codes follow. Written from every code in
 * the labs' published reports (Axiom `AX-2026-0001-AAAA`, Bioviridian `COA0009` show the shape) and tested against samples.
 */
export const LAB_CODE_PATTERNS: Readonly<Record<CoaLabId, RegExp>> = {
  axiom: /^AX-\d{4}-\d{4}-[A-Z0-9]{4}$/,
  bioviridian: /^COA\d{4}$/,
};

export const LAB_CODE_EXAMPLES: Readonly<Record<CoaLabId, string>> = {
  axiom: "AX-2026-0001-AAAA",
  bioviridian: "COA0009",
};

/** A report issued to another company: no lab, no code, nothing of ours to verify (D27). */
export const OTHER_LAB = "other" as const;
export type ReportLab = CoaLabId | typeof OTHER_LAB;

export const MAX_LOT_LENGTH = 60;
export const MAX_PURITY_LENGTH = 80;
export const MAX_PREVIOUS_LABEL_LENGTH = 60;

/** `99.88%`, `100%`, optionally one bracketed note: `99.78% (mean of the two components)`. */
const PURITY_PATTERN = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)%(?: \([^()]+\))?$/;

export function isValidPurity(value: string): boolean {
  return value.length <= MAX_PURITY_LENGTH && PURITY_PATTERN.test(value);
}

/**
 * Neither laboratory is ISO/IEC 17025 accredited, so the word and the standard are refused in any
 * text field (the build test over the shipped copy stays).
 */
export function claimsAccreditation(value: string): boolean {
  return /accredit/i.test(value) || /17025/.test(value);
}

export function isValidLabCode(labId: CoaLabId, code: string): boolean {
  return LAB_CODE_PATTERNS[labId].test(code);
}

/** Slug prefixes of the products whose reports are link-only (D22, D25, D46). */
const LINK_ONLY_PREFIXES = ["pl3-", "pl2-", "elora-"] as const;

/**
 * PL3, PL2 and Elora reports are link-only: no scan, image or PDF is shown or stored (D22, D25;
 * Elora from D46, because its report prints the product's old name).
 */
export function isLinkOnlySlug(slug: string): boolean {
  return LINK_ONLY_PREFIXES.some((prefix) => slug.startsWith(prefix));
}

// --- Files --------------------------------------------------------------------

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_COA_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_COA_IMAGE_SIDE = 4000;
export const COA_PREFIX = "coa/";

export const COA_UPLOAD_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type CoaUploadType = (typeof COA_UPLOAD_TYPES)[number];

export function isCoaUploadType(value: string): value is CoaUploadType {
  return (COA_UPLOAD_TYPES as readonly string[]).includes(value);
}

/** The most bytes a declared type may upload. */
export function maxBytesFor(contentType: CoaUploadType): number {
  return contentType === "application/pdf" ? MAX_PDF_BYTES : MAX_COA_IMAGE_BYTES;
}

/** A PDF starts with `%PDF-`. Checked on the bytes, never on the name or declared type. */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d];
  return signature.every((byte, index) => bytes[index] === byte);
}

const SITE_COA_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MEDIA_COA_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|webp)$/;

/**
 * Whether a report's `file` may be stored: a site path `/coa/<file>` (the files shipped in
 * `public/coa`, existing ones only) or `<media>/coa/<uuid>.pdf|webp` produced by the upload flow.
 * Not another host, not a protocol-relative `//host/...`, not a nested path.
 */
export function isCoaFileReference(value: string, mediaBaseUrl: string | undefined): boolean {
  if (value.startsWith("/coa/")) return SITE_COA_FILE.test(value.slice("/coa/".length));

  if (!mediaBaseUrl) return false;
  const prefix = `${mediaBaseUrl}/${COA_PREFIX}`;
  return value.startsWith(prefix) && MEDIA_COA_FILE.test(value.slice(prefix.length));
}

export function isPdfReference(file: string): boolean {
  return file.toLowerCase().endsWith(".pdf");
}
