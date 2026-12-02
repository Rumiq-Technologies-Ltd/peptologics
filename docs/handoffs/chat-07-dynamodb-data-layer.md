# Chat 07: Move the data layer from Supabase to DynamoDB

**Model:** Sonnet · **Branch:** `feature/dynamodb-data-layer` from `staging` (or `main` until the Git workstream is done) · **ADRs:** ADR-035, ADR-036 (if D5 is accepted) · **Status: READY.** D1–D5 are decided: one account, a separate staging table seeded from prod, design approved, admin page later (the Admin-page workstream), server-side product sort. See [00-README.md](./00-README.md).

Read [00-README.md](./00-README.md) first. Its rules apply here. Also read `docs/database.md`, which describes every invariant this must keep, and ADR-001 to ADR-004, ADR-011, ADR-027 and ADR-029.

## Facts as of 2026-11-24 (these override anything older in this file)

- **Already merged (from Chat 06):** `src/lib/aws/config.ts` exports `awsClientDefaults` (`region: "us-east-1"`, `maxAttempts: 1`, request timeout). **Reuse it; don't create another.** `aws-sdk-client-mock` is already a dev dependency. Only `@aws-sdk/client-dynamodb` and `@aws-sdk/lib-dynamodb` are new.
- **Branching:** branch `feature/dynamodb-data-layer` from `staging`; PR into `staging` (squash). CI must pass.
- **Env var prefix rule:** the Amplify build spec passes only these prefixes to the server: `SUPABASE_`, `RESEND_`, `INQUIRY_`, `CUSTOMER_`, `NEXT_PUBLIC_`, `REVALIDATE_`, `RATE_LIMIT_`, `APP_ENV`. Keep the name **`DYNAMODB_TABLE_NAME`**; the control chat will add `-e DYNAMODB_` to the build spec before any deploy needs it. Say so under "Needs from AWS".
- **No-downtime rule (same idea as SES):** add a switch **`INQUIRY_DATA_STORE`** = `supabase` | `dynamodb` (unset means `supabase`). Keep the Supabase repositories working behind the existing interfaces, and add DynamoDB ones next to them. `container.ts` picks by the switch. Shipping the code must change nothing until the switch is flipped. Supabase code is deleted in a later PR, after the 2-week fallback (D7).
- **Tables:** `peptologics-dev` (local development only), `peptologics-staging`, `peptologics-prod`. **`peptologics-dev` exists (created 2026-11-24)** with exactly the keys, GSI1–GSI3 and TTL on `expires_at`. Seed it with `--products-only`. Local credentials: use `AWS_PROFILE=peptologics-dev`; the control chat is restricting that profile to the dev table only. **Never point local code at `peptologics-prod`.**
- **IAM:** the live app's compute role (`peptologics-amplify-compute-prod`) exists and can only send SES email today. The control chat adds the DynamoDB actions you list, scoped to the one table and its indexes.
- **CI build step:** once the build no longer needs a live database (the products read uses the switch), propose adding `npm run build` to `.github/workflows/ci.yml` with placeholder env. Only if it really passes without credentials.

## What exists today (Supabase)

| Supabase                                                                                   | Used by                                                                                                                              | Behaviour that must survive                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `products` (12 rows)                                                                       | `product.repository.ts`: `findActive({category, search, sort})`, `findFeatured(limit)`, `findBySlug`, `findByIds`, `listActiveSlugs` | Only `status='active' AND deleted_at IS NULL` are public. Unique `slug` matching `^[a-z0-9]+(-[a-z0-9]+)*$`. `cost_per_mg` = `price_cents/100/strength_mg`, stored at full precision. `strength_unit` is `mg` or `ml`.                                                                                                                                                                                                                                                                                                                                    |
| `orders` + `order_items` + `notification_log`, written together by `create_inquiry(jsonb)` | `order.repository.ts` `create()`                                                                                                     | **Atomic:** one order, its N items and two `pending` notification rows (`email`, `customer_email`) all succeed or all fail. **Idempotent:** a repeated `idempotency_key` returns the original order with `created:false`, writes nothing, and sends no notifications. `order_number` = `PL-` + 6-digit sequence from 1000; gaps are fine. Item snapshots (`product_name`, `product_slug`, `strength_mg`). `subtotal_cents = unit_price_cents × quantity`. Quantity 1–99. One line per product. `coupon_code` and `discount_cents` computed on the server. |
| `notification_log` updates                                                                 | `notification.repository.ts` `recordOutcome`                                                                                         | One row per (order, channel). Status `pending`/`sent`/`failed`/`skipped`. `pending`+`failed` is the dead-letter list.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `rate_limit_hits` + `check_rate_limit()`                                                   | `rate-limit.repository.ts` `hit()`                                                                                                   | Atomic increment-and-test per salted-hash bucket per fixed window. Returns `{allowed, hit_count, limit, retry_after_seconds}`.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| DB connectivity                                                                            | `src/app/api/health/route.ts` via `isWriteClientAvailable`                                                                           | Health checks the real dependency                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

The CHECK constraints the database enforced today (lengths, email shape, enums, quantity, money invariants) **now have to be enforced in code**. That means the Zod schemas plus explicit service-level guards, each with a unit test.

## Proposed design (for the owner to approve as D3)

One table **per environment**: `peptologics-dev` (developers' machines only; there is no dev site), `peptologics-staging` (seeded from a copy of prod data, per D2) and `peptologics-prod`. On-demand billing. The control chat creates the tables; **this chat only writes code against them**.

| Entity               | PK                               | SK                  | Other keys / notes                                                                                                                                                                                         |
| -------------------- | -------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product              | `PRODUCT#<id>`                   | `META`              | `GSI1PK=PRODUCTS`, `GSI1SK=<sort_order zero-padded 6>#<name>` lists the catalog in one Query. `GSI2PK=SLUG#<slug>` looks up by slug. `cost_per_mg` is computed in code on write, never trusted from input. |
| Slug guard           | `SLUG#<slug>`                    | `GUARD`             | Written in the same transaction as a product, with `attribute_not_exists`, to enforce slug uniqueness                                                                                                      |
| Order                | `ORDER#<id>`                     | `META`              | `GSI1PK=ORDERS#<yyyy-mm>`, `GSI1SK=<created_at ISO>`: newest-first listing per month, for staff and a future admin page                                                                                    |
| Order item           | `ORDER#<id>`                     | `ITEM#<product_id>` | The SK makes one line per product automatic                                                                                                                                                                |
| Notification         | `ORDER#<id>`                     | `NOTIF#<channel>`   | Sparse `GSI3PK=NOTIF_OPEN` only while the status is `pending`/`failed`. Removing the attribute takes the row off the dead-letter list.                                                                     |
| Idempotency guard    | `IDEMP#<idempotency_key>`        | `GUARD`             | Holds `order_id`                                                                                                                                                                                           |
| Order-number counter | `COUNTER#order_number`           | `META`              | `UpdateItem ADD seq 1`, `ReturnValues: UPDATED_NEW`, **before** the transaction. Gaps are already accepted.                                                                                                |
| Rate-limit bucket    | `RL#<bucket_key>#<window_start>` | `META`              | `UpdateItem ADD hits 1`, `ReturnValues: UPDATED_NEW`. `expires_at` epoch is the table's TTL attribute.                                                                                                     |

**`create()` flow:**

1. `GetItem IDEMP#key`. If it exists, read that order and return `created:false`.
2. Otherwise increment the counter.
3. One `TransactWriteItems` writes the idempotency guard (`attribute_not_exists(PK)`), the order, the items and the two `pending` notifications.
4. If it fails with `TransactionCanceledException` because the guard condition failed (a concurrent duplicate), read back the winner's order and return `created:false`.

Maximum size per transaction: 1 + 25 lines (`MAX_DISTINCT_LINES`) + 2 + 1 = 29 items, well under the 100 limit.

**Products (D5):** `findActive` does one Query on GSI1, then filters (category, case-insensitive name search) and sorts **inside the repository**, on the server. That is acceptable at 12 products. ADR-036 records the limit at which it should be revisited.

## Scope (once unblocked)

1. **Dependencies (ask first):** `@aws-sdk/client-dynamodb` and `@aws-sdk/lib-dynamodb`, plus dev dependency `aws-sdk-client-mock` for unit tests.
2. **Shared AWS config:** reuse `src/lib/aws/` created by the SES workstream (region and client defaults). If the SES workstream hasn't merged yet, coordinate through the owner. Don't create a second copy.
3. **`src/lib/dynamodb/`:** a server-only document client. Table name from env `DYNAMODB_TABLE_NAME`, required. Explicit timeouts; no `any`.
4. **Re-implement the four repositories behind their existing interfaces**, so services and tests above them don't change. `src/services/container.ts` wires the new implementations.
5. **Translate errors:** DynamoDB errors become the existing `DatabaseError`. Never surface table or key names to users.
6. **Health route:** a cheap `DescribeTable` or a `GetItem` on a known key. Report which IAM action it needs.
7. **Env:** remove the `SUPABASE_*` variables from `env.ts` and `.env.example`. Add `DYNAMODB_TABLE_NAME`. **No `AWS_*`-prefixed names** (Amplify rejects them). Locally, the developer uses `AWS_PROFILE=peptologics-dev`, which exists in `~/.aws/config`. Put that in `.env.example` comments only.
8. **Migration script** `scripts/migrate-supabase-to-dynamodb.ts`:
   - Reads Supabase through the service-role key from env and writes to the table named by an argument. **`--dry-run` is the default.**
   - Idempotent: safe to run twice, using `PutItem` keyed on the same ids.
   - Keeps the original `id`, `order_number`, `created_at` and `updated_at`. Sets the counter to the highest existing order number.
   - Copies **everything**, including soft-deleted rows with `deleted_at` kept (D9).
   - Has a `--since <ISO timestamp>` option that copies only rows created or updated after that time, for the delta pass below.
   - Has a `--counter-floor <n>` option that sets the order-number counter to at least `n`.
   - Prints a **verification report**: row counts per entity, the sum of `subtotal_cents`, a spot check of 5 random orders field by field, and all 12 products' `cost_per_mg` against the values in `docs/database.md`.
   - **This chat does not run it against prod.** It runs only against `peptologics-dev` after the control chat has created the table and given the owner credentials. The control chat runs the prod migration.
9. **Tests:**
   - Unit tests with `aws-sdk-client-mock` for: idempotent replay, concurrent-duplicate cancellation, the rate-limit window rollover, product filter and sort, and a product missing from `findBySlug`.
   - Keep the existing service tests green.
10. **Docs:** rewrite `docs/database.md` for DynamoDB, with entity table, access patterns, invariants and where each old CHECK now lives. Write **ADR-035**, and ADR-036 if D5 is accepted. Leave `supabase/` in place, marked as legacy; deleting it is a later, separately approved step.

## Zero-downtime cutover (D6): design the script for this, but the control chat runs it

There is no dual-write code. The cutover works by copying, switching, then copying the gap:

1. **Full copy** of Supabase to `peptologics-prod`, run ahead of time and verified.
2. Set the counter **above** the highest Supabase order number with a safety gap: `--counter-floor <max + 100>`. Inquiries the old site saves during the switch keep their Supabase numbers, and new DynamoDB inquiries start above them, so numbers never collide.
3. Deploy the DynamoDB build. Amplify switches traffic atomically; the site and form stay up throughout.
4. **Delta copy** with `--since <time of step 1>`. This picks up any inquiry the old build saved during the switch. It's safe to repeat because writes are keyed on the original ids.
5. Supabase goes read-only and stays as the fallback for 2 weeks (D7).

The script's verification report must work for both the full pass and the delta pass.

## Out of scope

- Creating tables, IAM, TTL settings, PITR, or backups. The control chat does these.
- Running the prod migration.
- Any UI change.

## Needs from AWS (the control chat will provide these; list anything extra in your report)

- Table names per environment, with GSI1/GSI2/GSI3 names exactly as above. TTL attribute `expires_at`.
- IAM actions the app role needs: `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `Query`, `TransactWriteItems`, `ConditionCheckItem`, `DescribeTable`, on the table and its indexes only.

## Done when

- [ ] All four repositories have a DynamoDB implementation behind the unchanged interfaces, chosen by `INQUIRY_DATA_STORE` (default `supabase`).
- [ ] `npm run verify` passes
- [ ] The migration script's dry run against `peptologics-dev` produces a clean verification report (paste it into your report)
- [ ] End to end on a local dev server pointed at `peptologics-dev`: a submitted inquiry writes 1 order, its items and 2 notifications. A resubmission with the same key writes nothing. The 6th rapid submission is rate-limited.
- [ ] PR opened. Report sent.
