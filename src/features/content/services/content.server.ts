import "server-only";

import { cache } from "react";

import {
  SECTIONS,
  followsSettings,
  type SectionContent,
  type SectionId,
} from "@/features/content/constants/registry";

import { getPublicSettings } from "@/features/settings/services/settings.server";

import { createDynamoContentRepository } from "./content.repository.dynamodb";
import type { ContentRepository } from "./content.repository";
import { createContentService, resolveSection, type PageItems } from "./content.service";

/**
 * The public pages' way in (Components → Services → Repository). One Query per page per request
 * (`cache` shares it between the layout and the page), and defaults on any failure.
 */

let repository: ContentRepository | undefined;

export function getContentRepository(): ContentRepository {
  repository ??= createDynamoContentRepository();
  return repository;
}

const loadPage = cache((page: string): Promise<PageItems> =>
  createContentService({ repository: getContentRepository() }).loadPage(page),
);

/** The current text of a section, or the text that ships in the code. */
export async function getContent<I extends SectionId>(id: I): Promise<SectionContent<I>> {
  const items = await loadPage(SECTIONS[id].page);
  // Only the text that follows a setting (the minimum age) waits for the settings read.
  const context = followsSettings(id)
    ? { minimumAge: (await getPublicSettings()).minimumAge }
    : undefined;
  return resolveSection(id, items[SECTIONS[id].section], context);
}
