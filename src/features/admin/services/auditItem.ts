import { createAuditEntry } from "@/features/admin/services/audit.service";
import {
  buildAuditItem,
  type AuditAction,
  type AuditSource,
  type Item,
} from "@/lib/dynamodb/entities";

import type { AdminRole } from "@/lib/admin/roles";

/** The audit item an admin change writes in the same transaction as the change itself. */
export interface AuditActor {
  email: string;
  role: AdminRole;
  requestId: string;
}

export function buildChangeAuditItem(
  actor: AuditActor,
  action: AuditAction,
  target: string,
  changes: AuditSource["changes"],
  at: Date,
): Item {
  return buildAuditItem(
    createAuditEntry(
      {
        actorEmail: actor.email,
        actorRole: actor.role,
        action,
        target,
        changes,
        requestId: actor.requestId,
      },
      at,
    ),
  );
}
