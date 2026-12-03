import type { Item } from "@/lib/dynamodb/entities";

export interface AuditQuery {
  month: string;
  /** Substring of the actor email, already lower-cased. */
  person?: string;
  /** Action prefixes (an area), when filtering by area. */
  prefixes?: readonly string[];
  /** DynamoDB's key from the previous page, or undefined for the first. */
  startKey?: Record<string, unknown>;
  /** How many items DynamoDB reads before filtering. */
  limit: number;
}

export interface AuditQueryResult {
  items: Item[];
  lastKey: Record<string, unknown> | undefined;
}

/** Reads one month of the audit log, newest first. Persistence only. */
export interface ActivityRepository {
  queryMonth(query: AuditQuery): Promise<AuditQueryResult>;
}

/** What the activity screen needs to name a lab report: its lab and code. Null fields: none. */
export interface CoaReportLabel {
  labId: string | null;
  reportCode: string | null;
}

export interface ActivityNameRepository {
  /** One batch read by key. A report that is not found is simply absent from the map. */
  getReportLabels(
    reports: readonly { productId: string; reportId: string }[],
  ): Promise<ReadonlyMap<string, CoaReportLabel>>;
}
