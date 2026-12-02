import { toFieldErrors } from "@/features/admin/lab-reports/validation/coaReport.schema";
import { buildChangeAuditItem } from "@/features/admin/services/auditItem";
import type {
  ContentActor,
  PageSummary,
  PreviousVersion,
  SectionEdit,
  SectionSaveOutcome,
  SectionSummary,
} from "@/features/admin/content/types";
import {
  CONTENT_PAGES,
  DEFAULT_CONTENT_CONTEXT,
  SECTIONS,
  defaultsOf,
  sectionIdsOfPage,
  type ContentContext,
  type ContentAccess,
  type SectionId,
} from "@/features/content/constants/registry";
import {
  ContentWriteConflict,
  type ContentRepository,
  type ContentWriteStep,
} from "@/features/content/services/content.repository";
import {
  CONTENT_HISTORY_LIMIT,
  CONTENT_ITEM_MAX_BYTES,
} from "@/features/content/utils/contentLimits";
import {
  buildContentSectionItem,
  type ContentHistoryEntry,
  type Item,
} from "@/lib/dynamodb/entities";
import { roleSatisfies, type AdminRole } from "@/lib/admin/roles";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

/**
 * Admin rules for editing site content (D46): save, and restore the previous version.
 *
 * A save is live at once, so nothing is staged. Each save is one transaction: the section item
 * (current text plus its last versions) and its audit item, guarded by the version the form was
 * opened with. The audit item holds who, which section and the version numbers only, never text.
 * The service knows nothing about Next.js; the server actions refresh the pages afterwards.
 */

export interface ContentAdminDeps {
  repository: ContentRepository;
  /** Settings the shipped text follows (the minimum age, D50). Defaults when absent or failing. */
  getContext?: () => Promise<ContentContext>;
  now?: () => Date;
}

export interface ContentAdminService {
  /** The pages (and their sections) this role may edit, with each section's status. */
  listPages(role: AdminRole): Promise<PageSummary[]>;
  getForEdit(id: SectionId): Promise<SectionEdit>;
  save(
    id: SectionId,
    expectedVersion: number,
    input: unknown,
    actor: ContentActor,
  ): Promise<ServiceResult<SectionSaveOutcome>>;
  restorePrevious(
    id: SectionId,
    expectedVersion: number,
    actor: ContentActor,
  ): Promise<ServiceResult<SectionSaveOutcome>>;
}

export const CONFLICT_MESSAGE = "This section changed since you opened it. Reload.";
export const TOO_LARGE_MESSAGE = `This section is too large to save together with its earlier versions (the limit is ${CONTENT_ITEM_MAX_BYTES / 1024} KB). Shorten the text and try again.`;
const VALIDATION_MESSAGE = "Check the highlighted fields and try again.";
const NOTHING_TO_RESTORE_MESSAGE = "There is no earlier version to restore.";
const CANNOT_RESTORE_MESSAGE =
  "That earlier version can no longer be used, so it was not restored.";

/** Whether `role` may edit sections of the given access level. */
export function canEdit(role: AdminRole, access: ContentAccess): boolean {
  return roleSatisfies(role, access);
}

function storedVersion(item: Item | null): number {
  return item ? Number(item.version ?? 0) : 0;
}

function storedHistory(item: Item | null): ContentHistoryEntry[] {
  return Array.isArray(item?.history) ? (item.history as ContentHistoryEntry[]) : [];
}

function toPrevious(entry: ContentHistoryEntry | undefined): PreviousVersion | null {
  return entry ? { version: entry.version, savedAt: entry.saved_at ?? null } : null;
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createContentAdminService({
  repository,
  getContext,
  now = () => new Date(),
}: ContentAdminDeps): ContentAdminService {
  async function context(): Promise<ContentContext> {
    try {
      return (await getContext?.()) ?? DEFAULT_CONTENT_CONTEXT;
    } catch (error) {
      logger.warn("content_context_unavailable", { error });
      return DEFAULT_CONTENT_CONTEXT;
    }
  }

  function toEdit(
    id: SectionId,
    item: Item | null,
    ctx: ContentContext = DEFAULT_CONTENT_CONTEXT,
  ): SectionEdit {
    const definition = SECTIONS[id];
    const defaults = defaultsOf(id, ctx);
    const parsed = item ? definition.schema.safeParse(item.content) : null;
    const readable = parsed?.success === true;
    // Parsed too, so key order matches a saved value and "no change" compares like with like.
    const shipped = definition.schema.safeParse(defaults);

    return {
      id,
      label: definition.label,
      description: definition.description,
      content: readable ? parsed.data : shipped.success ? shipped.data : defaults,
      version: storedVersion(item),
      isDefault: !item,
      unreadable: Boolean(item) && !readable,
      previous: toPrevious(storedHistory(item)[0]),
      updatedAt: item ? String(item.updated_at ?? "") || null : null,
    };
  }

  /** The new item, or a failure when it would not fit comfortably in DynamoDB. */
  function checkedItem(
    id: SectionId,
    fields: Parameters<typeof buildContentSectionItem>[0],
  ): ServiceResult<Item> {
    const item = buildContentSectionItem(fields);
    if (Buffer.byteLength(JSON.stringify(item), "utf8") > CONTENT_ITEM_MAX_BYTES) {
      logger.warn("content_section_too_large", { section: id });
      return fail("VALIDATION_FAILED", TOO_LARGE_MESSAGE);
    }
    return ok(item);
  }

  async function commit(
    id: SectionId,
    item: Item,
    existing: Item | null,
    fromVersion: number,
    extraChanges: Record<string, { from: unknown; to: unknown }>,
    action: "content_saved" | "content_restored",
    actor: ContentActor,
    at: Date,
  ): Promise<ServiceResult<null>> {
    const definition = SECTIONS[id];
    const steps: ContentWriteStep[] = [
      {
        item,
        // The first save must create the item; every later one must find the version it opened.
        condition: existing
          ? { expression: "#v = :v", names: { "#v": "version" }, values: { ":v": fromVersion } }
          : { expression: "attribute_not_exists(PK)" },
      },
      {
        item: buildChangeAuditItem(
          actor,
          action,
          `${definition.page}/${definition.section}`,
          { version: { from: fromVersion, to: fromVersion + 1 }, ...extraChanges },
          at,
        ),
      },
    ];

    try {
      await repository.commit(steps);
      return ok(null);
    } catch (error) {
      if (error instanceof ContentWriteConflict) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      logger.error("content_commit_failed", { section: id, error });
      return fail("UNEXPECTED", "Unable to save. Please try again.");
    }
  }

  return {
    async listPages(role) {
      const visible = CONTENT_PAGES.filter((page) =>
        sectionIdsOfPage(page.id).every((id) => canEdit(role, SECTIONS[id].access)),
      );

      const ctx = await context();
      return Promise.all(
        visible.map(async (page): Promise<PageSummary> => {
          const items = await repository.listPageItems(page.id);
          const sections = sectionIdsOfPage(page.id).map((id): SectionSummary => {
            const definition = SECTIONS[id];
            const item = items.find(
              (candidate) => candidate.SK === `SECTION#${definition.section}`,
            );
            const edit = toEdit(id, item ?? null, ctx);
            return {
              id,
              label: definition.label,
              description: definition.description,
              isDefault: edit.isDefault,
              version: edit.version,
              updatedAt: edit.updatedAt,
              unreadable: edit.unreadable,
            };
          });
          return { id: page.id, label: page.label, sections };
        }),
      );
    },

    async getForEdit(id) {
      const { page, section } = SECTIONS[id];
      return toEdit(id, await repository.getSectionItem(page, section), await context());
    },

    async save(id, expectedVersion, input, actor) {
      const definition = SECTIONS[id];
      const parsed = definition.schema.safeParse(input);
      if (!parsed.success) {
        return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
          fieldErrors: toFieldErrors(parsed.error),
        });
      }

      const existing = await repository.getSectionItem(definition.page, definition.section);
      const current = storedVersion(existing);
      if (current !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);

      const ctx = await context();
      const live = toEdit(id, existing, ctx);
      if (!live.unreadable && same(parsed.data, live.content)) {
        return ok({ edit: live, changed: false });
      }

      const at = now();
      // The first edit keeps the shipped text as version 0, so it can be restored too.
      const kept: ContentHistoryEntry = existing
        ? { version: current, saved_at: String(existing.updated_at), content: existing.content }
        : { version: 0, content: defaultsOf(id, ctx) };

      const built = checkedItem(id, {
        page: definition.page,
        section: definition.section,
        content: parsed.data,
        version: current + 1,
        updated_at: at.toISOString(),
        history: [kept, ...storedHistory(existing)].slice(0, CONTENT_HISTORY_LIMIT),
      });
      if (!built.success) return built;

      const written = await commit(
        id,
        built.data,
        existing,
        current,
        {},
        "content_saved",
        actor,
        at,
      );
      if (!written.success) return written;

      return ok({ edit: toEdit(id, built.data, ctx), changed: true });
    },

    async restorePrevious(id, expectedVersion, actor) {
      const definition = SECTIONS[id];
      const existing = await repository.getSectionItem(definition.page, definition.section);
      if (!existing) return fail("NOT_FOUND", NOTHING_TO_RESTORE_MESSAGE);

      const current = storedVersion(existing);
      if (current !== expectedVersion) return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);

      const [previous, ...older] = storedHistory(existing);
      if (!previous) return fail("NOT_FOUND", NOTHING_TO_RESTORE_MESSAGE);

      // An old version is data like any other: it must still pass today's schema.
      const parsed = definition.schema.safeParse(previous.content);
      if (!parsed.success) return fail("VALIDATION_FAILED", CANNOT_RESTORE_MESSAGE);

      const at = now();
      const replaced: ContentHistoryEntry = {
        version: current,
        saved_at: String(existing.updated_at),
        content: existing.content,
      };

      const built = checkedItem(id, {
        page: definition.page,
        section: definition.section,
        content: parsed.data,
        version: current + 1,
        updated_at: at.toISOString(),
        history: [replaced, ...older].slice(0, CONTENT_HISTORY_LIMIT),
      });
      if (!built.success) return built;

      const written = await commit(
        id,
        built.data,
        existing,
        current,
        { restored_from_version: { from: null, to: previous.version } },
        "content_restored",
        actor,
        at,
      );
      if (!written.success) return written;

      return ok({ edit: toEdit(id, built.data), changed: true });
    },
  };
}
