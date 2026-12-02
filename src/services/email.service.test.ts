import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
vi.mock("@/lib/email", () => ({
  sendEmail: mocks.sendEmail,
  parseRecipients: (value: string) =>
    value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
}));
vi.mock("@/lib/resilience", () => ({
  withRetry: async <T>(work: () => Promise<T>) => work(),
}));
vi.mock("@/lib/env", () => ({
  env: {
    INQUIRY_NOTIFICATION_FROM: "PeptoLogics <website@peptologics.com>",
    INQUIRY_NOTIFICATION_TO: "env@peptologics.com",
  },
  isEmailConfigured: true,
  customerConfirmationFrom: "PeptoLogics <hello@peptologics.com>",
}));

import type { InquiryNotification } from "@/features/inquiry/types/inquiry";
import { makeCustomer } from "@/test/factories";
import { createEmailService } from "@/services/email.service";

const notification: InquiryNotification = {
  orderId: "order-1",
  orderNumber: "PL-001000",
  customer: makeCustomer() as InquiryNotification["customer"],
  items: [
    {
      productId: "product-1",
      productName: "PL3",
      productSlug: "pl3-10mg",
      strengthMg: 10,
      quantity: 2,
      unitPriceCents: 6000,
      subtotalCents: 12000,
    },
  ],
  subtotalCents: 12000,
  discountCents: 0,
  totalCents: 12000,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sendEmail.mockResolvedValue({ id: "msg-1" });
});

describe("EmailService with Settings (D50)", () => {
  it("falls back to INQUIRY_NOTIFICATION_TO when no recipient reader is given", async () => {
    await createEmailService().sendInquiryNotification(notification);
    expect(mocks.sendEmail.mock.calls[0]?.[0].to).toEqual(["env@peptologics.com"]);
  });

  it("sends the company email to the recipients Settings gives, read on each send", async () => {
    const getRecipients = vi
      .fn()
      .mockResolvedValueOnce(["one@peptologics.com"])
      .mockResolvedValueOnce(["two@peptologics.com", "three@peptologics.com"]);
    const service = createEmailService({ getRecipients });

    await service.sendInquiryNotification(notification);
    await service.sendInquiryNotification(notification);

    expect(mocks.sendEmail.mock.calls.map(([message]) => message.to)).toEqual([
      ["one@peptologics.com"],
      ["two@peptologics.com", "three@peptologics.com"],
    ]);
  });

  it("skips, rather than failing, when no usable recipient exists", async () => {
    const outcome = await createEmailService({
      getRecipients: async () => [],
    }).sendInquiryNotification(notification);
    expect(outcome).toMatchObject({ status: "skipped" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("uses the public contact email as the customer's reply address when set", async () => {
    const service = createEmailService({
      getRecipients: async () => ["internal@peptologics.com"],
      getReplyContext: async () => ({
        contactEmail: "public@peptologics.com",
        replyTimeNote: "We reply within 1 business day.",
      }),
    });

    await service.sendCustomerConfirmation(notification);

    const message = mocks.sendEmail.mock.calls[0]?.[0];
    expect(message.replyTo).toBe("public@peptologics.com");
    expect(message.text).toContain("write to public@peptologics.com");
    expect(message.text).toContain("We reply within 1 business day.");
    expect(message.text).not.toContain("within 24 hours");
    expect(message.text).not.toContain("internal@peptologics.com");
  });

  it("keeps today's behaviour (first internal recipient, 24 hours) when nothing is set", async () => {
    const service = createEmailService({
      getRecipients: async () => ["internal@peptologics.com", "other@peptologics.com"],
      getReplyContext: async () => ({}),
    });

    await service.sendCustomerConfirmation(notification);

    const message = mocks.sendEmail.mock.calls[0]?.[0];
    expect(message.replyTo).toBe("internal@peptologics.com");
    expect(message.text).toContain("within 24 hours");
  });
});
