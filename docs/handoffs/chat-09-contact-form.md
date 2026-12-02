# Chat 09: Contact form on /contact

Model: **Sonnet**. Branch **`feature/contact-form`** from the latest **`staging`**. One PR into `staging` (squash). Don't merge it yourself: the control chat merges.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, the report-back template, D33), `src/app/contact/page.tsx`, `src/app/api/inquiries/route.ts`, `src/features/inquiry/components/InquiryForm.tsx`, `src/features/inquiry/services/rate-limit.service.ts`, `src/lib/email/index.ts`, `src/lib/validations/inquiry.schema.ts`, `src/lib/security/*`, `src/features/inquiry/templates/*`, `src/lib/env.ts`.

**Give the owner a short plan first (files, the email texts, open questions). Build only after the owner approves it.**

## Decisions already made (owner, 2026-11-27, D33): don't re-ask

| #   | Decision                                                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Fields: **name, email, message**. No phone, no subject.                                                                                  |
| 2   | **Email only.** Messages are not saved in any database (no Supabase migration, no DynamoDB entity).                                      |
| 3   | Two emails per message: (a) to the company inbox, with **Reply-To set to the visitor's email**; (b) a **confirmation to the visitor**.   |
| 4   | Reuse the inquiry form's building blocks. Do **not** build a second, different pipeline.                                                 |
| 5   | ClickUp task "[Development] PL - Build contact/lead capture forms" moves to Complete once this ships (the control chat handles ClickUp). |

## What to build

1. **Form on `/contact`**, above the existing email details (keep those as the fallback).
   - React Hook Form + Zod, labelled fields, specific error messages, a "Sending…" state, and an on-page success message. Accessible and keyboard-friendly; works at 375 px.
   - Keep the page a Server Component. Only the form is a client component.
2. **Shared schema** `src/lib/validations/contact.schema.ts`, used by the client and the server.
   - name: 1–100 characters. email: a valid address, up to 254. message: 10–5000 characters.
   - Trim, and strip control characters (reuse `sanitize.ts`).
3. **Route handler** `POST /api/contact` (or a Server Action if simpler; say which in your plan). Keep it thin, in the same order as the inquiry route:
   - same-origin check (`isSameOrigin`)
   - honeypot: the same pattern as `InquiryForm` (a ref, not a schema field; a bot gets an ordinary success)
   - rate limit: reuse the rate-limit service with its **own bucket** (`contact:`), not the inquiry bucket
   - validate, then call a `ContactService` that sends the emails
   - same response shape (`jsonCreated` / `jsonFail`); never expose internal errors.
4. **Emails**, through the existing `sendEmail` dispatcher, so Resend today and SES after the switch both work. No new provider code.
   - **To the company:** use the existing `INQUIRY_NOTIFICATION_TO` / `_FROM`. Subject like "Website contact: <name>". Include name, email and message as plain text, all HTML-escaped. **Reply-To = the visitor's email**, validated, with no header injection (reject CR/LF).
   - **To the visitor:** use the existing `CUSTOMER_CONFIRMATION_FROM`. **Fixed text only**: don't echo the name or message back. Otherwise the form can be abused to send spam to any address. For example: "Thanks for contacting PeptoLogics. We've received your message and a representative will reply to this address." Plus the usual footer.
   - **Order and failures:**
     - Send the company email first. If it fails, return an error, and the form shows "We couldn't send your message. Please email us at <contact email>."
     - If only the visitor's confirmation fails, still return success, and log it.
     - Use the existing timeout and retry behaviour of the email layer.
   - **No new environment variables.** If you really need one, stop and ask: Amplify only passes whitelisted prefixes (see `docs/deployment.md`).
5. **Copy:** update the `contact/page.tsx` header comment (the "No contact form yet, on purpose" note) and the page lead text.
6. **Docs:** add the endpoint to `docs/api.md`.

## Tests and checks

- **Unit tests:**
  - schema (valid input, each invalid field, the length limits, CR/LF in the email)
  - honeypot
  - rate-limit bucket
  - the service: both emails sent, company failure returns an error, confirmation failure still returns success
  - email content: escaped, the visitor's email doesn't echo the message, Reply-To is set
- A form component test: labels, errors, success state, keyboard.
- `npm run verify`, plus screenshots at desktop and 375 px.

## Report back

Use the template in `00-README.md`. Include the PR link, the exact email texts, and anything you couldn't verify. The staging site has email turned off; the control chat verifies the real emails at the production release.
