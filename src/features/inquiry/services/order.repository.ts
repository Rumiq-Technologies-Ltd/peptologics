import type { CreateInquiryPayload, InquiryReceipt } from "@/features/inquiry/types/inquiry";

/**
 * Database access for the inquiry write path. One call, one transaction.
 *
 * The DynamoDB implementation (`order.repository.dynamodb.ts`) writes the order, its lines and
 * both notification items in a single transaction (ADR-035). This interface is the only thing
 * the service layer knows about it.
 */
export interface OrderRepository {
  /** Creates an inquiry, or returns the original if the key has been seen. */
  create(payload: CreateInquiryPayload): Promise<InquiryReceipt>;
}
