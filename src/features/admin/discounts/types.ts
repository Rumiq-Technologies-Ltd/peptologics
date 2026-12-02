import type { Discount, DiscountStatus } from "@/features/discounts/types";

/** A discount as the admin lists it: the stored fields plus the status worked out for now. */
export interface AdminDiscount extends Discount {
  status: DiscountStatus;
}

export interface DiscountActor {
  email: string;
  role: "owner" | "editor";
  requestId: string;
}

export interface DiscountChangeOutcome {
  discount: AdminDiscount;
}
