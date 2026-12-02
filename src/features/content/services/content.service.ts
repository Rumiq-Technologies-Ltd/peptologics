import { CONTENT_SK_PREFIX, type Item } from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";

import {
  SECTIONS,
  defaultsOf,
  sectionIdsOfPage,
  type ContentContext,
  type SectionContent,
  type SectionId,
} from "@/features/content/constants/registry";

import type { ContentRepository } from "./content.repository";

/**
 * Reads site content for the public pages (D46). Every method falls back to the text that ships in
 * the code, so a missing item, an item that no longer passes its schema, or an unreachable table
 * can never blank a page or fail a build. The fallback is logged.
 */

export type PageItems = Readonly<Record<string, Item>>;

/** The section's content from its stored item, or its defaults. Never throws. */
export function resolveSection<I extends SectionId>(
  id: I,
  item: Item | undefined,
  context?: ContentContext,
): SectionContent<I> {
  const definition = SECTIONS[id];
  if (!item) return defaultsOf(id, context);

  const parsed = definition.schema.safeParse(item.content);
  if (parsed.success) return parsed.data as SectionContent<I>;

  logger.warn("content_section_unreadable", { section: id });
  return defaultsOf(id, context);
}

export interface ContentService {
  /** The raw items of one page, keyed by section name; empty if the read fails. */
  loadPage(page: string): Promise<PageItems>;
  getSection<I extends SectionId>(id: I): Promise<SectionContent<I>>;
}

export function createContentService({
  repository,
}: {
  repository: ContentRepository;
}): ContentService {
  async function loadPage(page: string): Promise<PageItems> {
    try {
      const items = await repository.listPageItems(page);
      const byName: Record<string, Item> = {};

      for (const item of items) {
        const name = String(item.SK ?? "").slice(CONTENT_SK_PREFIX.length);
        if (name && sectionIdsOfPage(page).some((id) => SECTIONS[id].section === name)) {
          byName[name] = item;
        }
      }
      return byName;
    } catch (error) {
      logger.warn("content_page_read_failed", { page, error });
      return {};
    }
  }

  return {
    loadPage,
    async getSection(id) {
      const items = await loadPage(SECTIONS[id].page);
      return resolveSection(id, items[SECTIONS[id].section]);
    },
  };
}
