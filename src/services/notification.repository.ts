import type { NotificationOutcome } from "@/features/inquiry/types/inquiry";

/**
 * Database access for the notification delivery record.
 *
 * The order write creates one `pending` item per channel inside the order's own transaction,
 * so a channel can never be silently forgotten, even if the process dies before dispatch.
 * This repository only ever *updates* those items to their final outcome.
 */

export interface NotificationRepository {
  recordOutcome(orderId: string, outcome: NotificationOutcome): Promise<void>;
}
