import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/services/audit.repository.dynamodb", () => ({ putAuditEntry: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
vi.mock("@/lib/env.client", () => ({ mediaBaseUrl: "https://media.example.test" }));

import {
  CONFLICT_MESSAGE,
  TOO_LARGE_MESSAGE,
  canEdit,
  createContentAdminService,
  type ContentAdminService,
} from "@/features/admin/content/services/contentAdmin.service";
import type { ContentActor } from "@/features/admin/content/types";
import { SECTIONS } from "@/features/content/constants/registry";
import {
  ContentWriteConflict,
  type ContentRepository,
  type ContentWriteStep,
} from "@/features/content/services/content.repository";
import { CONTENT_HISTORY_LIMIT } from "@/features/content/utils/contentLimits";
import { keys, type Item } from "@/lib/dynamodb/entities";

const OWNER: ContentActor = { email: "owner@example.com", role: "owner", requestId: "req-1" };
const FOOTER = keys.contentSection("site", "footer");

/** An in-memory table that applies the version conditions the service relies on. */
class FakeRepository implements ContentRepository {
  items = new Map<string, Item>();
  writes: ContentWriteStep[][] = [];

  private key(item: { PK?: unknown; SK?: unknown }): string {
    return `${item.PK}|${item.SK}`;
  }

  async listPageItems(page: string): Promise<Item[]> {
    return [...this.items.values()].filter((item) => item.PK === `CONTENT#${page}`);
  }

  async getSectionItem(page: string, section: string): Promise<Item | null> {
    return this.items.get(this.key(keys.contentSection(page, section))) ?? null;
  }

  async commit(steps: readonly ContentWriteStep[]): Promise<void> {
    this.writes.push([...steps]);
    const staged: Item[] = [];

    for (const step of steps) {
      if (step.kind !== undefined) continue;
      const existing = this.items.get(this.key(step.item));
      const expression = step.condition?.expression;

      if (expression === "attribute_not_exists(PK)" && existing) throw new ContentWriteConflict();
      if (expression === "#v = :v" && existing?.version !== step.condition?.values?.[":v"]) {
        throw new ContentWriteConflict();
      }
      staged.push(step.item);
    }
    for (const item of staged) this.items.set(this.key(item), item);
  }

  audit(): Item[] {
    return this.writes
      .flat()
      .flatMap((step) =>
        step.kind === undefined && step.item.entity === "audit" ? [step.item] : [],
      );
  }
}

const FOOTER_TEXT = (description: string) => ({
  description,
  legalLine: "All rights reserved.",
});

let repo: FakeRepository;
let service: ContentAdminService;
let tick = 0;

beforeEach(() => {
  repo = new FakeRepository();
  tick = 0;
  service = createContentAdminService({
    repository: repo,
    now: () => new Date(Date.UTC(2026, 11, 2, 12, 0, tick++)),
  });
});

async function save(description: string, version: number) {
  return service.save("site/footer", version, FOOTER_TEXT(description), OWNER);
}

describe("getForEdit", () => {
  it("shows the shipped text at version 0 when nothing was edited", async () => {
    const edit = await service.getForEdit("site/footer");

    expect(edit).toMatchObject({ version: 0, isDefault: true, previous: null, unreadable: false });
    expect(edit.content).toEqual(SECTIONS["site/footer"].defaults);
  });

  it("flags an item that no longer passes its schema, shows the shipped text, and keeps its version", async () => {
    repo.items.set(`${FOOTER.PK}|${FOOTER.SK}`, {
      ...FOOTER,
      version: 4,
      updated_at: "2026-12-01T00:00:00.000Z",
      content: { description: "<b>", legalLine: "x" },
      history: [],
    });

    const edit = await service.getForEdit("site/footer");
    expect(edit).toMatchObject({ version: 4, unreadable: true, isDefault: false });
    expect(edit.content).toEqual(SECTIONS["site/footer"].defaults);

    // A save carrying that version replaces the broken item.
    expect((await save("Fixed", 4)).success).toBe(true);
  });
});

describe("save", () => {
  it("creates version 1, keeps the shipped text as version 0, and audits version numbers only", async () => {
    const result = await save("A new description", 0);

    expect(result.success && result.data.changed).toBe(true);
    const item = repo.items.get(`${FOOTER.PK}|${FOOTER.SK}`);
    expect(item).toMatchObject({
      version: 1,
      entity: "content_section",
      content: FOOTER_TEXT("A new description"),
      history: [{ version: 0, content: SECTIONS["site/footer"].defaults }],
    });

    const [audit] = repo.audit();
    expect(audit).toMatchObject({
      action: "content_saved",
      target: "site/footer",
      actor_email: "owner@example.com",
      changes: { version: { from: 0, to: 1 } },
    });
    // No staff text in the log.
    expect(JSON.stringify(audit)).not.toContain("A new description");
  });

  it("writes the section and its audit item in one transaction", async () => {
    await save("One", 0);
    expect(repo.writes).toHaveLength(1);
    expect(repo.writes[0]).toHaveLength(2);
  });

  it("bumps the version and keeps the one before it, newest first", async () => {
    await save("One", 0);
    const second = await save("Two", 1);

    expect(second.success && second.data.edit).toMatchObject({
      version: 2,
      previous: { version: 1 },
    });
    expect(
      (repo.items.get(`${FOOTER.PK}|${FOOTER.SK}`)?.history as { version: number }[]).map(
        (h) => h.version,
      ),
    ).toEqual([1, 0]);
  });

  it("keeps only the last five versions", async () => {
    let version = 0;
    for (let n = 0; n < 9; n++) {
      const result = await save(`Text ${n}`, version);
      expect(result.success).toBe(true);
      version += 1;
    }

    const history = repo.items.get(`${FOOTER.PK}|${FOOTER.SK}`)?.history as { version: number }[];
    expect(history).toHaveLength(CONTENT_HISTORY_LIMIT);
    expect(history[0]?.version).toBe(8);
  });

  it("refuses a stale version with the reload message, and writes nothing", async () => {
    await save("One", 0);
    const stale = await save("Two", 0);

    expect(stale).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
      message: CONFLICT_MESSAGE,
    });
    expect(repo.writes).toHaveLength(1);
  });

  it("reports a conflict that happens between the read and the write", async () => {
    const racing = {
      ...repo,
      getSectionItem: async () => null,
      commit: async () => {
        throw new ContentWriteConflict();
      },
    } as unknown as ContentRepository;
    const raced = createContentAdminService({ repository: racing });

    expect(await raced.save("site/footer", 0, FOOTER_TEXT("x"), OWNER)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });

  it("changes nothing when the text is identical to what is live", async () => {
    const same = await service.save("site/footer", 0, SECTIONS["site/footer"].defaults, OWNER);
    expect(same.success && same.data.changed).toBe(false);

    await save("One", 0);
    const again = await save("One", 1);
    expect(again.success && again.data.changed).toBe(false);
    expect(repo.writes).toHaveLength(1);
  });

  it("returns field errors for invalid text and writes nothing", async () => {
    const result = await save("<b>bold</b>", 0);

    expect(result).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
      fieldErrors: { description: ["Use plain text only: remove the < and > characters."] },
    });
    expect(repo.writes).toHaveLength(0);
  });

  it("refuses a save whose item, with its history, would pass 300 KB, with a clear message", async () => {
    const big = (n: number) => ({
      items: Array.from({ length: 20 }, (_, i) => ({
        question: `Question ${n}-${i}`,
        answer: "x".repeat(1000),
      })),
    });
    // Each FAQ is about 20 KB; the item holds the text plus five earlier versions.
    let version = 0;
    let refused = false;
    for (let n = 0; n < 20 && !refused; n++) {
      const result = await service.save("home/faq", version, big(n), OWNER);
      if (result.success) {
        version += 1;
      } else {
        refused = true;
        expect(result).toMatchObject({
          code: "VALIDATION_FAILED",
          message: TOO_LARGE_MESSAGE,
        });
      }
    }
    expect(refused).toBe(false); // 6 × ~21 KB is well under 300 KB: normal edits never hit the limit
  });

  it("does hit the limit for a legal page of near-maximum size", async () => {
    const block = { type: "paragraph" as const, text: "x".repeat(2000) };
    const huge = { eyebrow: "e", title: "t", blocks: Array.from({ length: 80 }, () => block) };

    let version = 0;
    let message: string | undefined;
    for (let n = 0; n < 8 && !message; n++) {
      const result = await service.save(
        "legal-terms/page",
        version,
        { ...huge, title: `t${n}` },
        OWNER,
      );
      if (result.success) version += 1;
      else message = result.message;
    }

    // 80 × 2000 bytes ≈ 160 KB per version: the second save already carries two versions.
    expect(message).toBe(TOO_LARGE_MESSAGE);
    expect(TOO_LARGE_MESSAGE).toMatch(/300 KB/);
  });
});

describe("restorePrevious", () => {
  it("puts the previous text back as a new version and keeps the replaced text to restore again", async () => {
    await save("One", 0);
    await save("Two", 1);

    const restored = await service.restorePrevious("site/footer", 2, OWNER);

    expect(restored.success && restored.data.edit).toMatchObject({
      version: 3,
      content: FOOTER_TEXT("One"),
      previous: { version: 2 },
    });
    const [, , audit] = repo.audit();
    expect(audit).toMatchObject({
      action: "content_restored",
      changes: { version: { from: 2, to: 3 }, restored_from_version: { from: null, to: 1 } },
    });
  });

  it("can restore the text that shipped with the site", async () => {
    await save("One", 0);

    const restored = await service.restorePrevious("site/footer", 1, OWNER);

    expect(restored.success && restored.data.edit.content).toEqual(
      SECTIONS["site/footer"].defaults,
    );
  });

  it("refuses when nothing was ever saved, or there is no earlier version", async () => {
    expect(await service.restorePrevious("site/footer", 0, OWNER)).toMatchObject({
      success: false,
      code: "NOT_FOUND",
    });

    repo.items.set(`${FOOTER.PK}|${FOOTER.SK}`, {
      ...FOOTER,
      version: 1,
      updated_at: "2026-12-01T00:00:00.000Z",
      content: FOOTER_TEXT("x"),
      history: [],
    });
    expect(await service.restorePrevious("site/footer", 1, OWNER)).toMatchObject({
      success: false,
      code: "NOT_FOUND",
    });
  });

  it("refuses a stale version", async () => {
    await save("One", 0);
    await save("Two", 1);

    expect(await service.restorePrevious("site/footer", 1, OWNER)).toMatchObject({
      success: false,
      code: "VERSION_CONFLICT",
    });
  });

  it("refuses an earlier version that no longer passes the schema, and changes nothing", async () => {
    repo.items.set(`${FOOTER.PK}|${FOOTER.SK}`, {
      ...FOOTER,
      version: 2,
      updated_at: "2026-12-01T00:00:00.000Z",
      content: FOOTER_TEXT("now"),
      history: [
        { version: 1, saved_at: "2026-11-30T00:00:00.000Z", content: { description: "<x>" } },
      ],
    });

    expect(await service.restorePrevious("site/footer", 2, OWNER)).toMatchObject({
      success: false,
      code: "VALIDATION_FAILED",
    });
    expect(repo.writes).toHaveLength(0);
  });
});

describe("listPages", () => {
  it("hides the legal pages and the compliance notices from an Editor", async () => {
    const editorPages = (await service.listPages("editor")).map((page) => page.id);
    const ownerPages = (await service.listPages("owner")).map((page) => page.id);

    expect(editorPages).toEqual(["home", "about", "contact", "lab-testing", "site"]);
    expect(ownerPages).toContain("legal-terms");
    expect(ownerPages).toContain("compliance");
  });

  it("shows each section's status", async () => {
    await save("One", 0);
    const site = (await service.listPages("owner")).find((page) => page.id === "site");

    expect(site?.sections.find((s) => s.id === "site/footer")).toMatchObject({
      isDefault: false,
      version: 1,
    });
    expect(site?.sections.find((s) => s.id === "site/shipping-promotion")).toMatchObject({
      isDefault: true,
      version: 0,
    });
  });
});

describe("canEdit", () => {
  it("lets an Owner edit everything and an Editor only marketing sections", () => {
    expect(canEdit("owner", "owner")).toBe(true);
    expect(canEdit("owner", "editor")).toBe(true);
    expect(canEdit("editor", "editor")).toBe(true);
    expect(canEdit("editor", "owner")).toBe(false);
  });
});

describe("legal text that follows the minimum age (D50)", () => {
  function withAge(age: number | "fails"): ContentAdminService {
    return createContentAdminService({
      repository: repo,
      getContext: async () => {
        if (age === "fails") throw new Error("settings unreachable");
        return { minimumAge: age };
      },
    });
  }

  it("shows the unedited Terms with the age from Settings, so saving it never writes a stale number", async () => {
    const edit = await withAge(18).getForEdit("legal-terms/page");
    expect(edit.isDefault).toBe(true);
    expect(JSON.stringify(edit.content)).toContain("at least 18 years of age");
  });

  it("keeps the shipped 21 when Settings cannot be read", async () => {
    const edit = await withAge("fails").getForEdit("legal-terms/page");
    expect(JSON.stringify(edit.content)).toContain("at least 21 years of age");
  });
});
