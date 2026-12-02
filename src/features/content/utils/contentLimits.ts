/** Versions kept per section for Restore previous (D46). */
export const CONTENT_HISTORY_LIMIT = 5;

/**
 * The most a section item (current text plus its history) may weigh when serialized. DynamoDB stops
 * at 400 KB; this keeps a wide margin, and a save over it is refused with a clear message.
 */
export const CONTENT_ITEM_MAX_BYTES = 300 * 1024;
