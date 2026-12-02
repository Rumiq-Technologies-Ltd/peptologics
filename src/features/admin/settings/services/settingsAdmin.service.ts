import { toFieldErrors } from "@/features/admin/lab-reports/validation/coaReport.schema";
import { buildChangeAuditItem } from "@/features/admin/services/auditItem";
import type {
  CompliancePreview,
  GroupEdit,
  SaveOutcome,
  SettingsActor,
  SettingsOverview,
  TestEmailOutcome,
} from "@/features/admin/settings/types";
import {
  describeComplianceChange,
  mentionsAge,
} from "@/features/admin/settings/utils/complianceChange";
import { hashRecipientList } from "@/features/admin/settings/utils/recipientsTest";
import { CONTENT_PAGES, SECTIONS, sectionIdsOfPage } from "@/features/content/constants/registry";
import type { ContentRepository } from "@/features/content/services/content.repository";
import {
  RECIPIENT_TEST_MAX_PER_HOUR,
  RECIPIENT_TEST_VALID_MINUTES,
} from "@/features/settings/constants/defaults";
import {
  SETTINGS_DEFINITIONS,
  SETTINGS_GROUPS,
  type SettingsContentByGroup,
  type SettingsGroupId,
} from "@/features/settings/constants/registry";
import {
  SettingsWriteConflict,
  type SettingsRepository,
  type SettingsWriteStep,
} from "@/features/settings/services/settings.repository";
import { readGroup, derivePause } from "@/features/settings/utils/resolveSettings";
import {
  complianceInputSchema,
  normalizeAddress,
  recipientsSchema,
} from "@/features/settings/validation/settings.schema";
import type { RateLimitRepository } from "@/features/inquiry/services/rate-limit.repository";
import type { EmailMessage, EmailSendResult } from "@/lib/email";
import {
  buildSettingsGroupItem,
  buildSettingsRecipientsTestItem,
  SETTINGS_SK_PREFIX,
  type Item,
} from "@/lib/dynamodb/entities";
import { logger } from "@/lib/logger";
import { fail, ok, type ServiceResult } from "@/types/result";

/**
 * Admin rules for Settings (D50). Owner only: the server action checks the role, this service
 * enforces the rules that belong to the data.
 *
 * - Each save is one transaction: the group item and its audit item, guarded by the version the
 *   form was opened with. The audit item holds who, which setting and old → new, never customer data.
 * - Recipients can only be saved after a test email for exactly that list was accepted by SES.
 * - Compliance, recipients and turning the pause on need `confirmed`; the screen asks first, and
 *   the server will not save without it.
 * - A minimum-age change raises the acknowledgement version so every visitor confirms again.
 */

export interface SettingsAdminDeps {
  repository: SettingsRepository;
  /** Read-only: the legal pages' items, to name the ones edited in Content that still state the old age. */
  content: Pick<ContentRepository, "listPageItems">;
  rateLimit: Pick<RateLimitRepository, "hit">;
  sendEmail: (message: EmailMessage) => Promise<EmailSendResult>;
  /** The company sender (`INQUIRY_NOTIFICATION_FROM`); empty when email is off. */
  emailFrom: string;
  /** Whether this deployment can send email. */
  emailOn: boolean;
  /** `NEXT_PUBLIC_CONTACT_EMAIL` and `INQUIRY_NOTIFICATION_TO`, shown as the fallback. */
  fallback: { contactEmail: string | null; recipients: string[] };
  now?: () => Date;
}

export interface SettingsAdminService {
  getOverview(): Promise<SettingsOverview>;
  save(args: {
    group: SettingsGroupId;
    expectedVersion: number;
    input: unknown;
    confirmed: boolean;
    actor: SettingsActor;
  }): Promise<ServiceResult<SaveOutcome>>;
  previewCompliance(input: unknown): Promise<ServiceResult<CompliancePreview>>;
  sendTestEmail(input: unknown, actor: SettingsActor): Promise<TestEmailOutcome>;
}

export const CONFLICT_MESSAGE = "These settings changed since you opened them. Reload.";
const VALIDATION_MESSAGE = "Check the highlighted fields and try again.";
export const CONFIRM_MESSAGE = "Please confirm the change first.";
export const TEST_FIRST_MESSAGE =
  "Send a test email to this list first. A list can only be saved after the test email was accepted.";
export const PAUSE_END_PAST_MESSAGE = "The end date and time must be in the future.";
const SAVE_FAILED = "Unable to save. Please try again.";

const SECONDS_PER_MINUTE = 60;
const TEST_BUCKET = "settings-test-email";
const SECONDS_PER_HOUR = 3600;

function storedVersion(item: Item | null): number {
  return item ? Number(item.version ?? 0) : 0;
}

function listAddresses(addresses: readonly string[]): string {
  return addresses.join(", ");
}

export function createSettingsAdminService({
  repository,
  content,
  rateLimit,
  sendEmail,
  emailFrom,
  emailOn,
  fallback,
  now = () => new Date(),
}: SettingsAdminDeps): SettingsAdminService {
  function toEdit<G extends SettingsGroupId>(group: G, item: Item | null): GroupEdit<G> {
    const definition = SETTINGS_DEFINITIONS[group];
    const parsed = item ? definition.storedSchema.safeParse(item.content) : null;
    const readable = parsed?.success === true;

    return {
      id: group,
      content: readable ? parsed.data : definition.defaults,
      version: storedVersion(item),
      isDefault: !item,
      unreadable: Boolean(item) && !readable,
      updatedAt: item ? String(item.updated_at ?? "") || null : null,
    };
  }

  /** Legal pages that were edited in Content and still contain `age`. */
  async function legalPagesMentioning(age: number): Promise<string[]> {
    const legal = CONTENT_PAGES.filter((page) => page.id.startsWith("legal-"));
    const found: string[] = [];

    for (const page of legal) {
      const items = await content.listPageItems(page.id);
      const edited = items.some((item) => {
        const known = sectionIdsOfPage(page.id).some(
          (id) => `SECTION#${SECTIONS[id].section}` === item.SK,
        );
        return known && mentionsAge(JSON.stringify(item.content ?? ""), age);
      });
      if (edited) found.push(page.label);
    }
    return found;
  }

  function diff(
    group: SettingsGroupId,
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ): Record<string, { from: unknown; to: unknown }> {
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const key of Object.keys(after)) {
      if (key === "ack_version") continue;
      const from = group === "recipients" ? listAddresses(before[key] as string[]) : before[key];
      const to = group === "recipients" ? listAddresses(after[key] as string[]) : after[key];
      if (JSON.stringify(from) !== JSON.stringify(to)) changes[key] = { from, to };
    }
    if (group === "compliance" && before.ack_version !== after.ack_version) {
      changes.ack_version = { from: before.ack_version, to: after.ack_version };
    }
    return changes;
  }

  function actionFor(group: SettingsGroupId, before: unknown, after: unknown): string {
    if (group !== "pause") return "settings_saved";
    const was = (before as SettingsContentByGroup["pause"]).enabled;
    const will = (after as SettingsContentByGroup["pause"]).enabled;
    if (!was && will) return "settings_paused";
    if (was && !will) return "settings_resumed";
    return "settings_saved";
  }

  return {
    async getOverview() {
      const items = await repository.listGroups();
      const byGroup = (group: SettingsGroupId) =>
        items.find((item) => item.SK === `${SETTINGS_SK_PREFIX}${group}`) ?? null;

      return {
        store: toEdit("store", byGroup("store")),
        recipients: toEdit("recipients", byGroup("recipients")),
        pause: toEdit("pause", byGroup("pause")),
        compliance: toEdit("compliance", byGroup("compliance")),
        fallback,
        emailOn,
      };
    },

    async save({ group, expectedVersion, input, confirmed, actor }) {
      if (!SETTINGS_GROUPS.includes(group)) return fail("NOT_FOUND", "Unknown setting.");

      const definition = SETTINGS_DEFINITIONS[group];
      const parsed = definition.inputSchema.safeParse(input);
      if (!parsed.success) {
        return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
          fieldErrors: toFieldErrors(parsed.error),
        });
      }

      const existing = await repository.getGroup(group);
      if (storedVersion(existing) !== expectedVersion) {
        return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
      }

      const before = toEdit(group, existing).content as Record<string, unknown>;
      const at = now();
      let next = parsed.data as Record<string, unknown>;

      if (group === "store") {
        next = { ...next, address: normalizeAddress(String(next.address)) };
      }

      if (group === "pause") {
        const pause = next as SettingsContentByGroup["pause"];
        if (pause.enabled && pause.ends_at !== "") {
          if (Date.parse(pause.ends_at) <= at.getTime()) {
            return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
              fieldErrors: { ends_at: [PAUSE_END_PAST_MESSAGE] },
            });
          }
          next = { ...pause, ends_at: new Date(pause.ends_at).toISOString() };
        }
        // Turning it on is the step that stops inquiries, so it needs the confirm.
        const wasOn = derivePause(before as SettingsContentByGroup["pause"], at).active;
        if (pause.enabled && !wasOn && !confirmed)
          return fail("VALIDATION_FAILED", CONFIRM_MESSAGE);
      }

      if (group === "recipients") {
        if (!confirmed) return fail("VALIDATION_FAILED", CONFIRM_MESSAGE);

        const marker = await repository.getRecipientsTest();
        const addresses = (next as SettingsContentByGroup["recipients"]).addresses;
        const valid =
          marker !== null &&
          marker.list_hash === hashRecipientList(addresses) &&
          Number(marker.for_version) === expectedVersion &&
          Number(marker.expires_at ?? 0) * 1000 > at.getTime();
        if (!valid) {
          return fail("VALIDATION_FAILED", TEST_FIRST_MESSAGE, {
            fieldErrors: { addresses: [TEST_FIRST_MESSAGE] },
          });
        }
        // One use without deleting anything: the save bumps the version, so this marker no longer
        // matches the next one and the next change to the list needs its own test.
      }

      if (group === "compliance") {
        if (!confirmed) return fail("VALIDATION_FAILED", CONFIRM_MESSAGE);
        const current = before as SettingsContentByGroup["compliance"];
        const input = next as { minimum_age: number; reminder_days: number };
        next = {
          ...input,
          ack_version: current.ack_version + (input.minimum_age !== current.minimum_age ? 1 : 0),
        };
      }

      const changes = diff(group, before, next);
      if (existing && Object.keys(changes).length === 0 && !toEdit(group, existing).unreadable) {
        return ok({ group: toEdit(group, existing), changed: false });
      }
      // Nothing saved yet and nothing different from the defaults: nothing to write either.
      if (!existing && Object.keys(changes).length === 0) {
        return ok({ group: toEdit(group, null), changed: false });
      }

      const item = buildSettingsGroupItem({
        group,
        content: next,
        version: expectedVersion + 1,
        updated_at: at.toISOString(),
        updated_by: actor.email,
      });

      const steps: SettingsWriteStep[] = [
        {
          item,
          // The first save must create the item; every later one must find the version it opened.
          condition: existing
            ? {
                expression: "#v = :v",
                names: { "#v": "version" },
                values: { ":v": expectedVersion },
              }
            : { expression: "attribute_not_exists(PK)" },
        },
        {
          item: buildChangeAuditItem(
            actor,
            actionFor(group, before, next),
            group,
            { version: { from: expectedVersion, to: expectedVersion + 1 }, ...changes },
            at,
          ),
        },
      ];

      try {
        await repository.commit(steps);
        return ok({ group: toEdit(group, item), changed: true });
      } catch (error) {
        if (error instanceof SettingsWriteConflict) {
          return fail("VERSION_CONFLICT", CONFLICT_MESSAGE);
        }
        logger.error("settings_commit_failed", { group, error });
        return fail("UNEXPECTED", SAVE_FAILED);
      }
    },

    async previewCompliance(input) {
      const parsed = complianceInputSchema.safeParse(input);
      if (!parsed.success) {
        return fail("VALIDATION_FAILED", VALIDATION_MESSAGE, {
          fieldErrors: toFieldErrors(parsed.error),
        });
      }

      const current = readGroup("compliance", await repository.listGroups());
      const ageChanged = parsed.data.minimum_age !== current.minimum_age;

      return ok({
        changes: describeComplianceChange(current, parsed.data),
        asksVisitorsAgain: ageChanged,
        staleLegalPages: ageChanged ? await legalPagesMentioning(current.minimum_age) : [],
      });
    },

    async sendTestEmail(input, actor) {
      const parsed = recipientsSchema.safeParse(input);
      if (!parsed.success) {
        return { status: "invalid", message: "Check the addresses and try again." };
      }
      if (!emailOn || emailFrom === "") {
        return {
          status: "email_off",
          message:
            "Email is off on this site, so a test email cannot be sent here. Nothing was saved.",
        };
      }

      try {
        const verdict = await rateLimit.hit(
          TEST_BUCKET,
          RECIPIENT_TEST_MAX_PER_HOUR,
          SECONDS_PER_HOUR,
        );
        if (!verdict.allowed) {
          return {
            status: "rate_limited",
            message: `You can send ${RECIPIENT_TEST_MAX_PER_HOUR} test emails an hour. Try again later.`,
          };
        }
      } catch (error) {
        // The limiter is only a brake on cost; a broken counter must not block the Owner.
        logger.error("settings_test_email_limit_failed", { error });
      }

      const addresses = parsed.data.addresses;
      let version: number;
      try {
        version = storedVersion(await repository.getGroup("recipients"));
      } catch (error) {
        logger.error("settings_test_version_failed", { error });
        return { status: "failed", message: "The test email could not be sent. Try again." };
      }

      try {
        await sendEmail({
          from: emailFrom,
          to: addresses,
          subject: "PeptoLogics: test email for inquiry notifications",
          text: "This is a test. If you can read this, new inquiries and contact-form messages will be sent to this address. No action is needed.",
          html: "<p>This is a test. If you can read this, new inquiries and contact-form messages will be sent to this address. No action is needed.</p>",
        });
      } catch (error) {
        logger.error("settings_test_email_failed", { error });
        return {
          status: "failed",
          message: "The test email could not be sent, so the list was not accepted. Try again.",
        };
      }

      const at = now();
      try {
        await repository.commit([
          {
            item: buildSettingsRecipientsTestItem({
              list_hash: hashRecipientList(addresses),
              for_version: version,
              tested_at: at.toISOString(),
              expires_at:
                Math.floor(at.getTime() / 1000) + RECIPIENT_TEST_VALID_MINUTES * SECONDS_PER_MINUTE,
            }),
          },
          {
            item: buildChangeAuditItem(
              actor,
              "settings_test_email_sent",
              "recipients",
              { recipients: { from: null, to: listAddresses(addresses) } },
              at,
            ),
          },
        ]);
      } catch (error) {
        logger.error("settings_test_marker_failed", { error });
        return {
          status: "failed",
          message: "The test email was sent, but it could not be recorded. Try again.",
        };
      }

      return {
        status: "sent",
        message: `Test email accepted for sending to ${addresses.length === 1 ? "this address" : `these ${addresses.length} addresses`}. Check the inbox, then save the list within ${RECIPIENT_TEST_VALID_MINUTES} minutes.`,
      };
    },
  };
}
