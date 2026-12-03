import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { createSettingsService } from "@/features/settings/services/settings.service";
import type { SettingsRepository } from "@/features/settings/services/settings.repository";
import { buildSettingsGroupItem, type Item } from "@/lib/dynamodb/entities";

const NOW = new Date("2026-12-10T12:00:00.000Z");
const ENV_RECIPIENTS = ["env@peptologics.com"];

function item(group: string, content: Record<string, unknown>): Item {
  return buildSettingsGroupItem({
    group,
    content,
    version: 1,
    updated_at: NOW.toISOString(),
    updated_by: "owner@example.com",
  });
}

function service(listGroups: () => Promise<Item[]>, timeoutMs = 50) {
  const repository = { listGroups } as unknown as SettingsRepository;
  return createSettingsService({
    repository,
    envContactEmail: "env@peptologics.com",
    envRecipients: ENV_RECIPIENTS,
    now: () => NOW,
    timeoutMs,
    retryTimeoutMs: timeoutMs,
  });
}

describe("recipients", () => {
  it("uses the saved list", async () => {
    const s = service(async () => [item("recipients", { addresses: ["saved@peptologics.com"] })]);
    expect(await s.getRecipients()).toEqual(["saved@peptologics.com"]);
  });

  it("falls back to the Amplify value when the saved list is empty or invalid", async () => {
    const empty = service(async () => [item("recipients", { addresses: [] })]);
    const invalid = service(async () => [item("recipients", { addresses: ["nope"] })]);
    expect(await empty.getRecipients()).toEqual(ENV_RECIPIENTS);
    expect(await invalid.getRecipients()).toEqual(ENV_RECIPIENTS);
  });

  it("falls back to the Amplify value on any error, without throwing", async () => {
    const s = service(async () => {
      throw new Error("table unreachable");
    });
    await expect(s.getRecipients()).resolves.toEqual(ENV_RECIPIENTS);
  });

  it("falls back to the Amplify value when the read is too slow", async () => {
    const s = service(() => new Promise<Item[]>(() => undefined), 20);
    await expect(s.getRecipients()).resolves.toEqual(ENV_RECIPIENTS);
  });
});

describe("pause and public values", () => {
  it("reports the pause from the stored item", async () => {
    const s = service(async () => [item("pause", { enabled: true, message: "Away", ends_at: "" })]);
    expect(await s.getPause()).toMatchObject({ active: true, message: "Away" });
  });

  it("treats an unreadable table as not paused, so an inquiry is never blocked by an outage", async () => {
    const s = service(async () => {
      throw new Error("table unreachable");
    });
    expect((await s.getPause()).active).toBe(false);
  });

  it("gives the code defaults and the Amplify email when the read fails", async () => {
    const s = service(async () => {
      throw new Error("table unreachable");
    });
    expect(await s.getPublic()).toMatchObject({
      contactEmail: "env@peptologics.com",
      minimumAge: 21,
      reminderDays: 30,
      ackVersion: 1,
    });
  });
});

describe("cold start retry", () => {
  const slow = () => new Promise<Item[]>(() => undefined);

  it("retries once after a timeout and uses the saved values", async () => {
    const listGroups = vi
      .fn<() => Promise<Item[]>>()
      .mockImplementationOnce(slow)
      .mockResolvedValueOnce([item("pause", { enabled: true, message: "Away", ends_at: "" })]);

    const s = service(listGroups, 20);

    expect(await s.getPause()).toMatchObject({ active: true, message: "Away" });
    expect(listGroups).toHaveBeenCalledTimes(2);
  });

  it("retries a failed read too, for recipients and public values", async () => {
    const listGroups = vi
      .fn<() => Promise<Item[]>>()
      .mockRejectedValueOnce(new Error("cold"))
      .mockResolvedValue([item("recipients", { addresses: ["saved@peptologics.com"] })]);

    expect(await service(listGroups, 20).getRecipients()).toEqual(["saved@peptologics.com"]);
  });

  it("falls back after one retry only, to not paused and the built-in recipients", async () => {
    const listGroups = vi.fn<() => Promise<Item[]>>().mockImplementation(slow);
    const s = service(listGroups, 20);

    expect((await s.getPause()).active).toBe(false);
    expect(await s.getRecipients()).toEqual(ENV_RECIPIENTS);
    expect(listGroups).toHaveBeenCalledTimes(4); // two reads, two attempts each
  });

  it("does not retry a read that succeeds", async () => {
    const listGroups = vi.fn<() => Promise<Item[]>>().mockResolvedValue([]);
    await service(listGroups, 20).getPublic();
    expect(listGroups).toHaveBeenCalledTimes(1);
  });
});
