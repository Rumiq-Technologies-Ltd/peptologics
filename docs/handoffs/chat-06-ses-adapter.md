# Chat 06: Replace Resend with Amazon SES

**Model:** Sonnet · **Branch:** `feature/ses-email` from `staging` (or `main` until the Git workstream is done) · **ADR:** ADR-037

Read [00-README.md](./00-README.md) first. Its rules apply here. Also read ADR-023 (email is the only notification channel) and ADR-027 (the customer confirmation is its own logged channel).

## What exists today

- `src/lib/resend/index.ts` is a ~100-line transport: a `fetch` POST to Resend, wrapped in `withTimeout` (`EMAIL_TIMEOUT_MS`). It exports `sendResendEmail` and `parseRecipients`, and supports `replyTo`.
- `src/services/email.service.ts` builds the internal notification and the customer confirmation from the templates and calls the transport through `withRetry` (`NOTIFICATION_RETRY_ATTEMPTS`).
  - **It never throws.**
  - **Missing configuration gives `skipped`, not `failed`.**
  - The customer confirmation sets `replyTo` to the customer's address (line ~89).
- `src/lib/env.ts` defines `RESEND_API_KEY`, `INQUIRY_NOTIFICATION_FROM`, `INQUIRY_NOTIFICATION_TO` and `CUSTOMER_CONFIRMATION_FROM`. It also exports `isEmailConfigured` (all three Resend values present) and `customerConfirmationFrom`, which falls back to the notification sender. A production refine requires all three Resend values; Chat 01 re-keys it on `APP_ENV`.
- `src/services/notification.service.test.ts` covers the outcomes.

## AWS facts, already set up by the control chat (2026-11-24)

- Region `us-east-1`. Domain identity **`peptologics.com` is verified**: Easy DKIM, MAIL FROM `mail.peptologics.com`.
- **Configuration set `peptologics-prod`.** Every send must pass `ConfigurationSetName: "peptologics-prod"`. It publishes bounce, complaint, reject, rendering-failure and delivery-delay events to SNS email alerts. Make the name an env var, **`INQUIRY_SES_CONFIGURATION_SET`**. Use the `INQUIRY_` prefix (already passed by the build spec), not `SES_`, which isn't passed.
- The account-level suppression list is on for bounces and complaints.
- **Production access is requested and PENDING** Amazon review (24–48 hours). Until it's approved, SES can only send to addresses at the verified domain. So a local test can send to an `@peptologics.com` address, but not to an outside customer address.
- Senders stay `PeptoLogics <inquiries@peptologics.com>` (internal) and `PeptoLogics <hello@peptologics.com>` (customer confirmation). The recipient stays `hello@peptologics.com`.
- IAM (the control chat creates it for the Amplify role): `ses:SendEmail` and `ses:SendRawEmail` on `arn:aws:ses:us-east-1:845322644840:identity/peptologics.com` and `arn:aws:ses:us-east-1:845322644840:configuration-set/peptologics-prod`. Nothing else.
- Local dev credentials: profile `peptologics-dev` (region `us-east-1`) in `~/.aws/config`. Use `AWS_PROFILE=peptologics-dev` locally; never commit keys.

## No-downtime rules (owner, 2026-11-24): these override anything above that conflicts

Resend stays the live provider until SES is fully proven. The switch is a setting, not a code deploy.

1. **Provider switch, not a replacement.** Keep the Resend transport. Add the SES transport next to it and choose between them with a new env var **`INQUIRY_EMAIL_PROVIDER`** = `resend` | `ses`. Default and unset mean `resend`. The `INQUIRY_` prefix is already passed by the Amplify build spec, so no build-spec change is needed. `RESEND_API_KEY` stays until the control chat confirms 2 weeks of clean SES sending; deleting `src/lib/resend/` is a separate, later PR.
2. **No automatic fallback** from SES to Resend inside one send. Two providers per email makes failures hard to trace. Rollback is flipping the env var back, plus one Amplify rebuild (about 2 minutes).
3. **Store the provider's message ID** on the `notification_log` row (new nullable column, or a field in the existing outcome; propose which in the plan). This lets SES delivery and bounce events be matched to an inquiry later.
4. The production refine in `env.ts` requires the Resend key only when the provider is `resend`. When it's `ses`, it requires the senders and recipient.
5. Also correct the stale WhatsApp lines in CLAUDE.md (Project Overview, Notifications section). ADR-023 made email the only channel.

DNS facts (control chat, 2026-11-24): Resend already sends via SES in `us-east-1`, using the `send.peptologics.com` MAIL FROM subdomain and the `resend._domainkey` DKIM key. Our own SES identity will use **`mail.peptologics.com`** as its MAIL FROM and its own Easy DKIM selectors, so the two set-ups coexist without touching each other's records or the root MX/SPF.

## Scope

1. **Dependency (ask first):** `@aws-sdk/client-sesv2`. Dev dependency `aws-sdk-client-mock` for tests (shared with the DynamoDB workstream; whichever chat adds it first wins).
2. **`src/lib/aws/config.ts`** (this chat creates it; the DynamoDB workstream reuses it):
   - The region as a constant `"us-east-1"`, or an `APP_AWS_REGION` env var. Not `AWS_REGION`: Amplify rejects env names starting with `AWS_`. Recommend the constant and record the reason.
   - Shared client defaults: `maxAttempts: 1`, because our own `withRetry` already retries and stacking the two multiplies attempts, plus a request timeout.
   - **No credentials in code or env.** On Amplify they come from the app's compute IAM role. Locally, from `AWS_PROFILE`.
3. **`src/lib/ses/index.ts`** replaces `src/lib/resend/`, keeping the same transport-only role:
   - Uses `SendEmailCommand` with `Content.Simple`: Subject, Text, and Html if the templates produce it.
   - Supports `ReplyToAddresses`.
   - `ConfigurationSetName` from env `INQUIRY_SES_CONFIGURATION_SET` (see the AWS facts above), which lets bounces and complaints be tracked. The control chat creates it.
   - **Header-injection guard:** reject or strip CR/LF in subject, from, to and reply-to, even though SES builds the MIME. Unit-test it.
   - Map SES errors to the existing `ExternalServiceError`. Treat throttling and 5xx as retryable; treat `MessageRejected`, `MailFromDomainNotVerified` and similar as non-retryable, so they fail fast.
   - Keep `parseRecipients` (move it as-is).
4. **`src/lib/env.ts`, email section only:**
   - Keep `RESEND_API_KEY` (no-downtime rule 1); require it only when the provider is `resend`.
   - Add `INQUIRY_EMAIL_PROVIDER` and `INQUIRY_SES_CONFIGURATION_SET`.
   - `isEmailConfigured` = `INQUIRY_NOTIFICATION_FROM` and `INQUIRY_NOTIFICATION_TO` present.
   - The production refine requires those two.
   - Keep the `CUSTOMER_CONFIRMATION_FROM` fallback unchanged.
   - Rebase on Chat 01 first.
5. **`email.service.ts`:** swap the transport import. The never-throw, `skipped`/`failed`/`sent` and retry contracts stay as they are.
6. **`.env.example`:** remove the Resend lines. Add the new variables with comments. Senders must be on the SES-verified domain.
7. **Tests:** update `notification.service.test.ts` and add `src/lib/ses` tests with `aws-sdk-client-mock` for: success, retryable failure, non-retryable failure, timeout, the CR/LF guard, and reply-to passed through.
8. **Do not delete `src/lib/resend/`** in this PR (no-downtime rule 1).
9. **Docs:** write ADR-037 (SES replaces Resend; credentials via the IAM role; why `maxAttempts: 1`). Update the email parts of `docs/api.md` and `docs/architecture.md` if they mention Resend (the Docs workstream is told to leave those to you).

## Out of scope

Domain verification, DKIM/SPF/DMARC, leaving the SES sandbox, the configuration set, and IAM. The control chat does all of these.

## Needs from AWS (the control chat will provide these)

- The verified sending domain and the exact `FROM` addresses.
- Whether the account is still in the SES sandbox. In the sandbox, every recipient must be verified, so live tests only go to verified addresses.
- IAM for the app role: `ses:SendEmail` on the domain identity (and the configuration set, if used). Nothing else.

## Done when

- [ ] No `resend` references remain in `src` (apart from history in docs)
- [ ] `npm run verify` passes. The new tests listed in step 7 exist and pass.
- [ ] Not live-tested until the control chat confirms the domain is verified. Then: a local dev run with `AWS_PROFILE=peptologics-dev` sends both emails to a verified test inbox. Report the result.
- [ ] PR opened. Report sent.
