import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import {
  DEFAULT_ACK_VERSION,
  DEFAULT_MINIMUM_AGE,
  DEFAULT_REMINDER_DAYS,
} from "@/features/settings/constants/defaults";
import {
  derivePause,
  readGroup,
  resolvePublicSettings,
  resolveRecipients,
} from "@/features/settings/utils/resolveSettings";
import { buildSettingsGroupItem, type Item } from "@/lib/dynamodb/entities";

const NOW = new Date("2026-12-10T12:00:00.000Z");

function group(name: string, content: Record<string, unknown>): Item {
  return buildSettingsGroupItem({
    group: name,
    content,
    version: 1,
    updated_at: NOW.toISOString(),
    updated_by: "owner@example.com",
  });
}

const resolve = (items: Item[], envContactEmail: string | undefined = undefined) =>
  resolvePublicSettings(items, { envContactEmail, now: NOW });

describe("public settings defaults", () => {
  it("uses the code values, shows no new details, and is not paused when nothing is saved", () => {
    expect(resolve([])).toEqual({
      contactEmail: undefined,
      phone: undefined,
      address: undefined,
      replyTimeNote: undefined,
      minimumAge: DEFAULT_MINIMUM_AGE,
      reminderDays: DEFAULT_REMINDER_DAYS,
      ackVersion: DEFAULT_ACK_VERSION,
      pause: { active: false, message: "", endsAt: null },
    });
  });

  it("falls back to the Amplify contact email until one is saved", () => {
    expect(resolve([], "hello@peptologics.com").contactEmail).toBe("hello@peptologics.com");

    const saved = group("store", {
      contact_email: "sales@peptologics.com",
      phone: "",
      address: "",
      reply_time_note: "",
    });
    expect(resolve([saved], "hello@peptologics.com").contactEmail).toBe("sales@peptologics.com");
  });

  it("treats a cleared field as nothing to show, never as an empty label", () => {
    const settings = resolve([
      group("store", { contact_email: "", phone: "", address: "", reply_time_note: "" }),
    ]);
    expect(settings.phone).toBeUndefined();
    expect(settings.address).toBeUndefined();
    expect(settings.replyTimeNote).toBeUndefined();
  });

  it("shows a filled phone, address and reply-time line", () => {
    const settings = resolve([
      group("store", {
        contact_email: "",
        phone: "+1 (555) 010-0100",
        address: "1 Lab Way\n  Suite 2  \n\nSpringfield",
        reply_time_note: "We reply within 1 business day.",
      }),
    ]);
    expect(settings.phone).toBe("+1 (555) 010-0100");
    expect(settings.address).toBe("1 Lab Way\nSuite 2\nSpringfield");
    expect(settings.replyTimeNote).toBe("We reply within 1 business day.");
  });

  it("uses the defaults for a group that no longer passes its schema", () => {
    const settings = resolve([
      group("compliance", { minimum_age: 5, reminder_days: 30, ack_version: 1 }),
    ]);
    expect(settings.minimumAge).toBe(DEFAULT_MINIMUM_AGE);
  });

  it("reads saved compliance values and the acknowledgement version", () => {
    const settings = resolve([
      group("compliance", { minimum_age: 18, reminder_days: 7, ack_version: 3 }),
    ]);
    expect(settings).toMatchObject({ minimumAge: 18, reminderDays: 7, ackVersion: 3 });
  });
});

describe("recipients fallback", () => {
  it("returns the saved list when it is valid", () => {
    expect(
      resolveRecipients([
        group("recipients", { addresses: ["a@peptologics.com", "b@peptologics.com"] }),
      ]),
    ).toEqual(["a@peptologics.com", "b@peptologics.com"]);
  });

  it.each([
    ["nothing saved", []],
    ["an empty list", [group("recipients", { addresses: [] })]],
    ["an invalid address", [group("recipients", { addresses: ["not-an-address"] })]],
    [
      "more than five",
      [
        group("recipients", {
          addresses: Array.from({ length: 6 }, (_, i) => `a${i}@peptologics.com`),
        }),
      ],
    ],
    ["the wrong shape", [group("recipients", { addresses: "a@peptologics.com" })]],
  ])("returns nothing for %s, so the Amplify value is used", (_name, items) => {
    expect(resolveRecipients(items as Item[])).toBeUndefined();
  });
});

describe("pause state", () => {
  const pause = (content: Record<string, unknown>) => readGroup("pause", [group("pause", content)]);

  it("is active with the owner's message while on and no end is set", () => {
    expect(
      derivePause(pause({ enabled: true, message: " Back on 5 Jan. ", ends_at: "" }), NOW),
    ).toEqual({ active: true, message: "Back on 5 Jan.", endsAt: null });
  });

  it("is active until the end time, then ends by itself with no save", () => {
    const content = pause({ enabled: true, message: "Away", ends_at: "2026-12-10T12:30:00.000Z" });
    expect(derivePause(content, NOW).active).toBe(true);
    expect(derivePause(content, new Date("2026-12-10T12:30:00.000Z")).active).toBe(false);
    expect(derivePause(content, new Date("2026-12-11T00:00:00.000Z")).active).toBe(false);
  });

  it("is not active when switched off", () => {
    expect(derivePause(pause({ enabled: false, message: "Away", ends_at: "" }), NOW).active).toBe(
      false,
    );
  });
});
