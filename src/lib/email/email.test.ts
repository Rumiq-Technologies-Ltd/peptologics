import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseRecipients, sendEmail, type EmailMessage } from "@/lib/email";

const mocks = vi.hoisted(() => ({
  env: {
    INQUIRY_SES_CONFIGURATION_SET: "peptologics-prod" as string | undefined,
  },
  sendSesEmail: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("@/lib/ses", () => ({ sendSesEmail: mocks.sendSesEmail }));

const message: EmailMessage = {
  from: "a@peptologics.com",
  to: ["b@peptologics.com"],
  subject: "s",
  text: "t",
  html: "<p>t</p>",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("sendEmail", () => {
  it("sends through SES with the configuration set", async () => {
    mocks.sendSesEmail.mockResolvedValue({ id: "ses-1" });

    await expect(sendEmail(message)).resolves.toEqual({ id: "ses-1" });
    expect(mocks.sendSesEmail).toHaveBeenCalledWith(message, "peptologics-prod");
  });

  it("passes the failure on when SES rejects", async () => {
    mocks.sendSesEmail.mockRejectedValue(new Error("rejected"));

    await expect(sendEmail(message)).rejects.toThrow("rejected");
  });
});

describe("parseRecipients", () => {
  it("splits, trims and drops empties", () => {
    expect(parseRecipients(" a@x.com, ,b@x.com ,")).toEqual(["a@x.com", "b@x.com"]);
  });
});
