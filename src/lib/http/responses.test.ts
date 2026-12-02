import { describe, expect, it } from "vitest";

import { jsonFromServiceFailure } from "@/lib/http/responses";
import { fail } from "@/types/result";

describe("jsonFromServiceFailure", () => {
  it("answers a paused inquiry with 503, the stable code and the owner's message, in the usual envelope", async () => {
    const response = jsonFromServiceFailure(fail("INQUIRIES_PAUSED", "Closed until 5 January."));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      success: false,
      message: "Closed until 5 January.",
      code: "INQUIRIES_PAUSED",
    });
  });
});
