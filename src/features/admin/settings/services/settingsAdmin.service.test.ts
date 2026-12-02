import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/services/audit.repository.dynamodb", () => ({ putAuditEntry: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import {
  CONFIRM_MESSAGE,
  CONFLICT_MESSAGE,
  PAUSE_END_PAST_MESSAGE,
  TEST_FIRST_MESSAGE,
  createSettingsAdminService,
  type SettingsAdminDeps,
  type SettingsAdminService,
} from "@/features/admin/settings/services/settingsAdmin.service";
import type { SettingsActor } from "@/features/admin/settings/types";
import {
  SettingsWriteConflict,
  type SettingsRepository,
  type SettingsWriteStep,
} from "@/features/settings/services/settings.repository";
import {
  buildSettingsGroupItem,
  keys,
  SETTINGS_SK_PREFIX,
  type Item,
} from "@/lib/dynamodb/entities";
import type { ContentRepository } from "@/features/content/services/content.repository";

const OWNER: SettingsActor = { email: "owner@example.com", role: "owner", requestId: "req-1" };
const NOW = new Date("2026-12-10T12:00:00.000Z");
const LIST = ["a@peptologics.com", "b@peptologics.com"];

/** An in-memory table that applies the conditions and deletes the service relies on. */
class FakeRepository implements SettingsRepository {
  items = new Map<string, Item>();
  writes: SettingsWriteStep[][] = [];

  private key(item: { PK?: unknown; SK?: unknown }): string {
    return `${item.PK}|${item.SK}`;
  }

  async listGroups(): Promise<Item[]> {
    return [...this.items.values()].filter((item) =>
      String(item.SK).startsWith(SETTINGS_SK_PREFIX),
    );
  }
  async getGroup(group: string): Promise<Item | null> {
    return this.items.get(this.key(keys.settingsGroup(group))) ?? null;
  }
  async getRecipientsTest(): Promise<Item | null> {
    return this.items.get(this.key(keys.settingsRecipientsTest)) ?? null;
  }

  async commit(steps: readonly SettingsWriteStep[]): Promise<void> {
    this.writes.push([...steps]);
    for (const step of steps) {
      if (step.kind !== undefined) continue;
      const existing = this.items.get(this.key(step.item));
      const expression = step.condition?.expression;
      if (expression === "attribute_not_exists(PK)" && existing) throw new SettingsWriteConflict();
      if (expression === "#v = :v" && existing?.version !== step.condition?.values?.[":v"]) {
        throw new SettingsWriteConflict();
      }
    }
    for (const step of steps) {
      if (step.kind === "delete") this.items.delete(this.key(step.key));
      else if (step.kind === undefined) this.items.set(this.key(step.item), step.item);
    }
  }

  audit(): Item[] {
    return this.writes
      .flat()
      .flatMap((step) =>
        step.kind === undefined && step.item.entity === "audit" ? [step.item] : [],
      );
  }
}

let repo: FakeRepository;
let sendEmail: ReturnType<typeof vi.fn>;
let hit: ReturnType<typeof vi.fn>;
let content: { listPageItems: ReturnType<typeof vi.fn> };
let service: SettingsAdminService;
let now: Date;

function build(overrides: Partial<SettingsAdminDeps> = {}): SettingsAdminService {
  return createSettingsAdminService({
    repository: repo,
    content: content as unknown as Pick<ContentRepository, "listPageItems">,
    rateLimit: { hit } as never,
    sendEmail: sendEmail as never,
    emailFrom: "PeptoLogics <website@peptologics.com>",
    emailOn: true,
    fallback: { contactEmail: "env@peptologics.com", recipients: ["env@peptologics.com"] },
    now: () => now,
    ...overrides,
  });
}

beforeEach(() => {
  repo = new FakeRepository();
  sendEmail = vi.fn(async () => ({ id: "msg-1" }));
  hit = vi.fn(async () => ({ allowed: true, hitCount: 1, limit: 5, retryAfterSeconds: 60 }));
  content = { listPageItems: vi.fn(async () => []) };
  now = new Date(NOW);
  service = build();
});

async function testThenSave(addresses: string[]) {
  const tested = await service.sendTestEmail({ addresses }, OWNER);
  const version = (await repo.getGroup("recipients"))?.version ?? 0;
  const saved = await service.save({
    group: "recipients",
    expectedVersion: Number(version),
    input: { addresses },
    confirmed: true,
    actor: OWNER,
  });
  return { tested, saved };
}

describe("store details", () => {
  it("saves with an audit entry showing old → new, and nothing customer-related", async () => {
    const result = await service.save({
      group: "store",
      expectedVersion: 0,
      input: {
        contact_email: "hello@peptologics.com",
        phone: "+1 (555) 010-0100",
        address: "1 Lab Way\n\nSpringfield",
        reply_time_note: "",
      },
      confirmed: false,
      actor: OWNER,
    });

    expect(result).toMatchObject({ success: true, data: { changed: true } });
    const stored = await repo.getGroup("store");
    expect(stored?.version).toBe(1);
    expect(stored?.content).toMatchObject({
      phone: "+1 (555) 010-0100",
      address: "1 Lab Way\nSpringfield",
    });

    const [entry] = repo.audit();
    expect(entry).toMatchObject({
      action: "settings_saved",
      target: "store",
      actor_email: "owner@example.com",
    });
    expect(entry?.changes).toMatchObject({ phone: { from: "", to: "+1 (555) 010-0100" } });
  });

  it("refuses a phone with letters, an address of five lines and a bad email, naming the fields", async () => {
    const result = await service.save({
      group: "store",
      expectedVersion: 0,
      input: {
        contact_email: "nope",
        phone: "call me",
        address: "1\n2\n3\n4\n5",
        reply_time_note: "",
      },
      confirmed: false,
      actor: OWNER,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual([
        "address",
        "contact_email",
        "phone",
      ]);
    }
    expect(repo.writes).toHaveLength(0);
  });

  it("can clear a field again, and saving no change writes nothing", async () => {
    const filled = { contact_email: "", phone: "555 0100", address: "", reply_time_note: "" };
    await service.save({
      group: "store",
      expectedVersion: 0,
      input: filled,
      confirmed: false,
      actor: OWNER,
    });
    const cleared = await service.save({
      group: "store",
      expectedVersion: 1,
      input: { ...filled, phone: "" },
      confirmed: false,
      actor: OWNER,
    });
    expect(cleared).toMatchObject({ success: true, data: { changed: true } });

    const again = await service.save({
      group: "store",
      expectedVersion: 2,
      input: { ...filled, phone: "" },
      confirmed: false,
      actor: OWNER,
    });
    expect(again).toMatchObject({ success: true, data: { changed: false } });
    expect(repo.writes).toHaveLength(2);
  });

  it("reports a conflict when someone saved first", async () => {
    const input = { contact_email: "", phone: "555 0100", address: "", reply_time_note: "" };
    await service.save({
      group: "store",
      expectedVersion: 0,
      input,
      confirmed: false,
      actor: OWNER,
    });
    const stale = await service.save({
      group: "store",
      expectedVersion: 0,
      input: { ...input, phone: "555 0111" },
      confirmed: false,
      actor: OWNER,
    });
    expect(stale).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
      message: CONFLICT_MESSAGE,
    });
  });
});

describe("recipients: the test email gate", () => {
  it("refuses to save a list that was never tested", async () => {
    const result = await service.save({
      group: "recipients",
      expectedVersion: 0,
      input: { addresses: LIST },
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
      message: TEST_FIRST_MESSAGE,
    });
    expect(repo.writes).toHaveLength(0);
  });

  it("saves after SES accepted a test for exactly this list, in any order or letter case", async () => {
    await service.sendTestEmail({ addresses: LIST }, OWNER);
    const result = await service.save({
      group: "recipients",
      expectedVersion: 0,
      input: { addresses: ["B@peptologics.com", "a@peptologics.com"] },
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: true, data: { changed: true } });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]).toMatchObject({ to: LIST });
  });

  it("refuses a list that differs from the tested one", async () => {
    await service.sendTestEmail({ addresses: LIST }, OWNER);
    const result = await service.save({
      group: "recipients",
      expectedVersion: 0,
      input: { addresses: [...LIST, "c@peptologics.com"] },
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, message: TEST_FIRST_MESSAGE });
  });

  it("refuses once the test is older than 15 minutes", async () => {
    await service.sendTestEmail({ addresses: LIST }, OWNER);
    now = new Date(NOW.getTime() + 16 * 60_000);
    const result = await service.save({
      group: "recipients",
      expectedVersion: 0,
      input: { addresses: LIST },
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, message: TEST_FIRST_MESSAGE });
  });

  it("uses a test once: the next change needs its own", async () => {
    const { saved } = await testThenSave(LIST);
    expect(saved.success).toBe(true);

    const changed = await service.save({
      group: "recipients",
      expectedVersion: 1,
      input: { addresses: ["a@peptologics.com"] },
      confirmed: true,
      actor: OWNER,
    });
    expect(changed).toMatchObject({ success: false, message: TEST_FIRST_MESSAGE });
  });

  it("refuses a test made against an older version of the list", async () => {
    await service.sendTestEmail({ addresses: LIST }, OWNER);
    // Someone else saved a different list in between: the version moved on.
    const moved = buildSettingsGroupItem({
      group: "recipients",
      content: { addresses: ["z@peptologics.com"] },
      version: 1,
      updated_at: NOW.toISOString(),
      updated_by: "owner@example.com",
    });
    repo.items.set(`${moved.PK}|${moved.SK}`, moved);
    const result = await service.save({
      group: "recipients",
      expectedVersion: 1,
      input: { addresses: LIST },
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, message: TEST_FIRST_MESSAGE });
  });

  it("never deletes anything: the app role may not delete settings items", async () => {
    await testThenSave(LIST);
    expect(repo.writes.flat().some((step) => step.kind === "delete")).toBe(false);
  });

  it("needs the confirm step even after a test", async () => {
    await service.sendTestEmail({ addresses: LIST }, OWNER);
    const result = await service.save({
      group: "recipients",
      expectedVersion: 0,
      input: { addresses: LIST },
      confirmed: false,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, message: CONFIRM_MESSAGE });
  });

  it("does not accept a failed send: no marker, so nothing can be saved", async () => {
    sendEmail.mockRejectedValueOnce(new Error("SES refused"));
    const outcome = await service.sendTestEmail({ addresses: LIST }, OWNER);
    expect(outcome.status).toBe("failed");
    expect(await repo.getRecipientsTest()).toBeNull();
  });

  it("reports that email is off, without sending or writing anything", async () => {
    service = build({ emailOn: false, emailFrom: "" });
    const outcome = await service.sendTestEmail({ addresses: LIST }, OWNER);
    expect(outcome.status).toBe("email_off");
    expect(outcome.message).toMatch(/Email is off on this site/);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(repo.writes).toHaveLength(0);
  });

  it("limits test emails to five an hour", async () => {
    hit.mockResolvedValueOnce({ allowed: false, hitCount: 6, limit: 5, retryAfterSeconds: 600 });
    const outcome = await service.sendTestEmail({ addresses: LIST }, OWNER);
    expect(outcome.status).toBe("rate_limited");
    expect(sendEmail).not.toHaveBeenCalled();
    expect(hit).toHaveBeenCalledWith(expect.any(String), 5, 3600);
  });

  it("rejects an invalid list, more than five addresses and duplicates", async () => {
    for (const addresses of [
      ["not-an-address"],
      [],
      Array.from({ length: 6 }, (_, i) => `a${i}@peptologics.com`),
      ["a@peptologics.com", "A@peptologics.com"],
    ]) {
      expect((await service.sendTestEmail({ addresses }, OWNER)).status).toBe("invalid");
    }
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("records the saved list in Activity as staff emails only", async () => {
    await testThenSave(LIST);
    const saved = repo.audit().find((entry) => entry.action === "settings_saved");
    expect(saved?.changes).toMatchObject({ addresses: { from: "", to: LIST.join(", ") } });
  });
});

describe("pause", () => {
  const pauseInput = (overrides: Record<string, unknown> = {}) => ({
    enabled: true,
    message: "Back on 5 January.",
    ends_at: "",
    ...overrides,
  });

  it("needs the confirm step to turn the pause on", async () => {
    const result = await service.save({
      group: "pause",
      expectedVersion: 0,
      input: pauseInput(),
      confirmed: false,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, message: CONFIRM_MESSAGE });
  });

  it("turns on, records it as a pause, and turns off again recorded as a resume", async () => {
    await service.save({
      group: "pause",
      expectedVersion: 0,
      input: pauseInput(),
      confirmed: true,
      actor: OWNER,
    });
    await service.save({
      group: "pause",
      expectedVersion: 1,
      input: pauseInput({ enabled: false }),
      confirmed: false,
      actor: OWNER,
    });
    expect(repo.audit().map((entry) => entry.action)).toEqual([
      "settings_paused",
      "settings_resumed",
    ]);
  });

  it("requires a message while on", async () => {
    const result = await service.save({
      group: "pause",
      expectedVersion: 0,
      input: pauseInput({ message: "  " }),
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, fieldErrors: { message: expect.any(Array) } });
  });

  it("refuses an end time in the past and stores a future one as UTC", async () => {
    const past = await service.save({
      group: "pause",
      expectedVersion: 0,
      input: pauseInput({ ends_at: "2026-12-10T11:00:00.000Z" }),
      confirmed: true,
      actor: OWNER,
    });
    expect(past).toMatchObject({
      success: false,
      fieldErrors: { ends_at: [PAUSE_END_PAST_MESSAGE] },
    });

    const future = await service.save({
      group: "pause",
      expectedVersion: 0,
      input: pauseInput({ ends_at: "2026-12-12T09:00:00.000Z" }),
      confirmed: true,
      actor: OWNER,
    });
    expect(future.success).toBe(true);
    expect((await repo.getGroup("pause"))?.content).toMatchObject({
      ends_at: "2026-12-12T09:00:00.000Z",
    });
  });

  it("does not ask to confirm again when the pause is already on", async () => {
    await service.save({
      group: "pause",
      expectedVersion: 0,
      input: pauseInput(),
      confirmed: true,
      actor: OWNER,
    });
    const edited = await service.save({
      group: "pause",
      expectedVersion: 1,
      input: pauseInput({ message: "Back on 6 January." }),
      confirmed: false,
      actor: OWNER,
    });
    expect(edited.success).toBe(true);
  });
});

describe("compliance", () => {
  const input = (minimum_age: number, reminder_days = 30) => ({ minimum_age, reminder_days });

  it.each([
    [17, 30],
    [100, 30],
    [21, 0],
    [21, 366],
    [21.5, 30],
  ])("refuses age %s with %s days", async (age, days) => {
    const result = await service.save({
      group: "compliance",
      expectedVersion: 0,
      input: input(age, days),
      confirmed: true,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(repo.writes).toHaveLength(0);
  });

  it("accepts the limits themselves: ages 18 and 99, 1 and 365 days", async () => {
    for (const [age, days, version] of [
      [18, 1, 0],
      [99, 365, 1],
    ] as const) {
      const result = await service.save({
        group: "compliance",
        expectedVersion: version,
        input: input(age, days),
        confirmed: true,
        actor: OWNER,
      });
      expect(result.success).toBe(true);
    }
  });

  it("needs the confirm step", async () => {
    const result = await service.save({
      group: "compliance",
      expectedVersion: 0,
      input: input(18),
      confirmed: false,
      actor: OWNER,
    });
    expect(result).toMatchObject({ success: false, message: CONFIRM_MESSAGE });
  });

  it("raises the acknowledgement version when the minimum age changes", async () => {
    const result = await service.save({
      group: "compliance",
      expectedVersion: 0,
      input: input(18),
      confirmed: true,
      actor: OWNER,
    });
    expect(result.success).toBe(true);
    expect((await repo.getGroup("compliance"))?.content).toMatchObject({
      minimum_age: 18,
      reminder_days: 30,
      ack_version: 2,
    });
    expect(repo.audit()[0]?.changes).toMatchObject({
      minimum_age: { from: 21, to: 18 },
      ack_version: { from: 1, to: 2 },
    });
  });

  it("does not raise it for a change of reminder days alone", async () => {
    await service.save({
      group: "compliance",
      expectedVersion: 0,
      input: input(21, 7),
      confirmed: true,
      actor: OWNER,
    });
    const stored = (await repo.getGroup("compliance"))?.content;
    expect(stored).toMatchObject({ minimum_age: 21, reminder_days: 7, ack_version: 1 });
  });

  it("keeps raising it with each age change", async () => {
    await service.save({
      group: "compliance",
      expectedVersion: 0,
      input: input(18),
      confirmed: true,
      actor: OWNER,
    });
    await service.save({
      group: "compliance",
      expectedVersion: 1,
      input: input(21),
      confirmed: true,
      actor: OWNER,
    });
    expect((await repo.getGroup("compliance"))?.content).toMatchObject({
      minimum_age: 21,
      ack_version: 3,
    });
  });

  describe("the confirm pop-up preview", () => {
    it("names the change, and says everyone confirms again after an age change", async () => {
      const result = await service.previewCompliance(input(18, 7));
      expect(result).toEqual({
        success: true,
        data: {
          changes: ["Minimum age 21 → 18", "Research-use reminder 30 → 7 days"],
          asksVisitorsAgain: true,
          staleLegalPages: [],
        },
      });
    });

    it("does not ask visitors again for a change of days alone", async () => {
      const result = await service.previewCompliance(input(21, 14));
      expect(result).toMatchObject({
        success: true,
        data: { asksVisitorsAgain: false, changes: ["Research-use reminder 30 → 14 days"] },
      });
    });

    it("names legal pages edited in Content that still state the old age", async () => {
      content.listPageItems.mockImplementation(async (page: string) =>
        page === "legal-terms"
          ? [
              {
                PK: "CONTENT#legal-terms",
                SK: "SECTION#page",
                content: {
                  blocks: [{ type: "paragraph", text: "You must be at least 21 years of age." }],
                },
              },
            ]
          : page === "legal-privacy"
            ? [
                {
                  PK: "CONTENT#legal-privacy",
                  SK: "SECTION#page",
                  content: {
                    blocks: [{ type: "paragraph", text: "We keep records for 210 days." }],
                  },
                },
              ]
            : [],
      );
      const result = await service.previewCompliance(input(18));
      expect(result).toMatchObject({
        success: true,
        data: { staleLegalPages: ["Legal: Terms of Use"] },
      });
    });

    it("looks for the old age only when the age changes", async () => {
      await service.previewCompliance(input(21, 7));
      expect(content.listPageItems).not.toHaveBeenCalled();
    });

    it("refuses an invalid value", async () => {
      expect(await service.previewCompliance(input(5))).toMatchObject({ success: false });
    });
  });
});

describe("overview", () => {
  it("shows defaults and the Amplify fallbacks when nothing is saved", async () => {
    const overview = await service.getOverview();
    expect(overview.store).toMatchObject({ isDefault: true, version: 0 });
    expect(overview.compliance.content).toMatchObject({ minimum_age: 21, reminder_days: 30 });
    expect(overview.fallback.recipients).toEqual(["env@peptologics.com"]);
    expect(overview.emailOn).toBe(true);
  });

  it("flags a stored group that can no longer be read", async () => {
    repo.items.set(
      "k",
      buildSettingsGroupItem({
        group: "compliance",
        content: { minimum_age: 3 },
        version: 4,
        updated_at: NOW.toISOString(),
        updated_by: "owner@example.com",
      }),
    );
    const overview = await service.getOverview();
    expect(overview.compliance).toMatchObject({ unreadable: true, version: 4 });
    expect(overview.compliance.content.minimum_age).toBe(21);
  });
});
