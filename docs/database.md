# Database — PeptoLogics

**DynamoDB**, one table per environment, in `us-east-1` (ADR-035): `peptologics-prod` (live),
`peptologics-staging` and `peptologics-dev` (developer machines only). It is the only data store;
the Supabase code was removed at Stage 4 (2026-12-02) and the owner then deletes the Supabase project. The old Postgres schema is in git
history (`docs/database-supabase-legacy.md` and `supabase/`, before the commit that removed them).
`DYNAMODB_TABLE_NAME` is required: the build and the server refuse to start without it.
`INQUIRY_DATA_STORE` is optional and accepts only `dynamodb`.

Design rationale: ADR-035 (single-table design) and ADR-036 (catalog filtering in the repository) in
[decisions.md](./decisions.md). Older ADRs 001–004 and 011 describe the Postgres versions of the
same invariants.

---

## Tables and indexes

| Table                 | Used by                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------- |
| `peptologics-dev`     | Developers' own machines only. There is no dev site. Products only, never customer data |
| `peptologics-staging` | The Amplify `staging` site. Seeded with a copy of prod data (D2)                        |
| `peptologics-prod`    | The Amplify `main` site                                                                 |

All three are identical: on-demand billing; key `PK` (S) + `SK` (S); TTL attribute `expires_at`.
Never point a local machine at `peptologics-prod`.

| Index  | Keys               | Projection | Serves                                                         |
| ------ | ------------------ | ---------- | -------------------------------------------------------------- |
| `GSI1` | `GSI1PK`, `GSI1SK` | ALL        | The catalog, orders by month, and lab reports (`COAS`, sparse) |
| `GSI2` | `GSI2PK`           | ALL        | A product by slug; an order by its number                      |
| `GSI3` | `GSI3PK`, `GSI3SK` | ALL        | Notifications still `pending` or `failed` (sparse)             |

Attribute names are the old column names (`snake_case`); a null column is an absent attribute. Key
formats live in one file, `src/lib/dynamodb/entities.ts`, shared by the repositories and the migration
script.

## Entities

| Entity               | PK                               | SK                     | Other keys and notes                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | -------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product              | `PRODUCT#<id>`                   | `META`                 | `GSI1PK=PRODUCTS`, `GSI1SK=<sort_order, 6 digits>#<name>`, `GSI2PK=SLUG#<slug>`. `cost_per_mg` is computed on write. `version` (optimistic lock; absent = 0), `previous_slugs` (list)                                                                                                                                                                                                                                                         |
| Lab report           | `PRODUCT#<product_id>`           | `COA#<report_id>`      | `GSI1PK=COAS`, `GSI1SK=<product_id>#<report_id>` (every report, one Query). `entity=coa_report`, `lab_id`, `report_code` (absent when unverified, stored exactly as typed), `lot`, `purity`, `file` (`/coa/...` or a media URL; absent = link-only), `role` (`current`/`previous`/`archived`), `previous_label`, `version`, `deleted_at` (set while archived) (D42)                                                                           |
| Slug guard           | `SLUG#<slug>`                    | `GUARD`                | Written with a product under `attribute_not_exists`, to make a slug unique. `entity=slug_guard`, `product_id`                                                                                                                                                                                                                                                                                                                                 |
| Retired slug         | `SLUG#<slug>`                    | `GUARD`                | The same item after the admin renames the product (D26): `entity=slug_redirect`, `product_id`, `retired_at`. (Items written before 2026-11-28 also carry `GSI1PK=SLUG_REDIRECTS`; nothing reads it.) Never deleted, so no other product can take the slug                                                                                                                                                                                     |
| Order                | `ORDER#<id>`                     | `META`                 | `GSI1PK=ORDERS#<yyyy-mm UTC>`, `GSI1SK=<created_at ISO>`: newest-first per month, for the admin. `GSI2PK=ORDERNO#<order_number>` opens an order by its number. `version` (optimistic lock, bumped by admin writes; absent = 0). `deleted_at` = hidden as test or spam                                                                                                                                                                         |
| Order item           | `ORDER#<id>`                     | `ITEM#<product_id>`    | The sort key makes one line per product automatic                                                                                                                                                                                                                                                                                                                                                                                             |
| Notification         | `ORDER#<id>`                     | `NOTIF#<channel>`      | `channel` is `email` or `customer_email`. `GSI3PK=NOTIF_OPEN`, `GSI3SK=<created_at>#<order_id>#<channel>` only while open                                                                                                                                                                                                                                                                                                                     |
| Order staff note     | `ORDER#<id>`                     | `NOTE#<ISO>#<id>`      | `entity=order_note`, `body`, `author_email`, `author_role`, `created_at`. Append-only, staff-only (D41). Orders copied at the migration start with none                                                                                                                                                                                                                                                                                       |
| Idempotency guard    | `IDEMP#<idempotency_key>`        | `GUARD`                | Holds `order_id` and `order_number`, so a replay is answered with one read                                                                                                                                                                                                                                                                                                                                                                    |
| Order-number counter | `COUNTER#order_number`           | `META`                 | `seq`. Advanced with `SET seq = if_not_exists(seq, 999) + 1`, so a fresh table's first order is `PL-001000`                                                                                                                                                                                                                                                                                                                                   |
| Content section      | `CONTENT#<page>`                 | `SECTION#<section>`    | `entity=content_section`, `content` (the section's plain text, validated by its schema), `version` (optimistic lock, starts at 1), `updated_at`, `history` (the last 5 earlier versions, newest first: `version`, `saved_at`, `content`; version 0 is the text that ships in the code). A page is one Query on its partition; the public read leaves `history` out. No index keys. No item means "show the text from the code" (D46, ADR-042) |
| Admin audit entry    | `AUDIT#<yyyy-mm>`                | `<ISO timestamp>#<id>` | `actor_email`, `actor_role`, `action`, `target`, `changes`, `request_id`. Append-only; one month is one Query (ADR-038, [admin.md](./admin.md)). Staff actions (ADR-043): `staff_invited`, `staff_invite_sent_again`, `staff_role_changed`, `staff_disabled`, `staff_enabled`; `target` is `<email> (<cognito sub>)`, role changes carry `changes.role` `{from, to}`                                                                          |
| Rate-limit bucket    | `RL#<bucket_key>#<window_start>` | `META`                 | `hits`, advanced by `ADD`. `expires_at` (epoch seconds) is the TTL attribute                                                                                                                                                                                                                                                                                                                                                                  |

## Access patterns

| Need                           | How                                                                                                                                     | Code                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Catalog, filter, sort, search  | One Query on `GSI1PK=PRODUCTS`, then filter and sort in code (ADR-036)                                                                  | `product.repository.dynamodb.ts`, `product.query.ts` |
| Featured, by ids, slug list    | The same catalog Query, filtered in code                                                                                                | `product.repository.dynamodb.ts`                     |
| Product by slug                | Query `GSI2` on `SLUG#<slug>`                                                                                                           | `product.repository.dynamodb.ts`                     |
| Create an inquiry              | Read the guard, advance the counter, one `TransactWriteItems`                                                                           | `order.repository.dynamodb.ts`                       |
| Record a notification outcome  | `UpdateItem`; `sent`/`skipped` remove the `GSI3` keys                                                                                   | `notification.repository.dynamodb.ts`                |
| Dead-letter list (not sent)    | Query `GSI3PK=NOTIF_OPEN`                                                                                                               | The admin orders list (email badge)                  |
| Orders, newest first           | Query `GSI1PK=ORDERS#<yyyy-mm>`, descending, one month at a time                                                                        | `orderAdmin.repository.dynamodb.ts`                  |
| Order by number                | Query `GSI2` on `ORDERNO#<number>`, then Query `PK=ORDER#<id>` for its lines, notifications and notes                                   | `orderAdmin.repository.dynamodb.ts`                  |
| New orders (home card)         | `Select: COUNT` Query per month on `GSI1`, filtered to `new` and not hidden                                                             | `orderAdmin.repository.dynamodb.ts`                  |
| Activity log (admin)           | Query `PK=AUDIT#<yyyy-mm>`, newest first, 25 a page, `FilterExpression` on `actor_email` / `action` prefix, cursor = `LastEvaluatedKey` | `activity.repository.dynamodb.ts`                    |
| Last changes (admin home)      | Query `PK=AUDIT#<yyyy-mm>`, `Limit` 5, newest first; the month before when this one has fewer                                           | `activity.service.ts`                                |
| Inquiries, last 7 days (home)  | The order-list Query for this and last month (`GSI1`), counted in code                                                                  | `homeSummary.service.ts`                             |
| Admin product list             | The same catalog Query, every status                                                                                                    | `productAdmin.repository.dynamodb.ts`                |
| Site text of one page          | Query `PK=CONTENT#<page>`, `SK` begins with `SECTION#`, without `history`                                                               | `content.repository.dynamodb.ts`                     |
| One section to edit            | GetItem `CONTENT#<page>` / `SECTION#<section>` (with `history`)                                                                         | `content.repository.dynamodb.ts`                     |
| Lab reports, all (Lab Testing) | One Query on `GSI1PK=COAS`, grouped by product id and joined to the catalog                                                             | `coa.repository.dynamodb.ts`                         |
| Lab reports of one product     | Query `PK=PRODUCT#<id>` with `begins_with(SK, "COA#")`                                                                                  | `coaAdmin.repository.dynamodb.ts`                    |
| Redirect target of a slug      | `GetItem` the guard, then `GetItem` its product                                                                                         | `product.repository.dynamodb.ts`                     |
| Rate limit                     | One `UpdateItem ... ADD hits 1 ... ReturnValues UPDATED_NEW`                                                                            | `rate-limit.repository.dynamodb.ts`                  |
| Health                         | The catalog read (needs `Query` on `GSI1`)                                                                                              | `src/app/api/health/route.ts`                        |

## Invariants and where each now lives

DynamoDB accepts any item, so what Postgres enforced with CHECK constraints, foreign keys and
functions is enforced in code. The write path refuses an order that breaks any rule below
(`order.invariants.ts`, one unit test per rule) before it touches the table; the Zod schema still
produces the friendly field errors earlier.

| Postgres guarantee                                                  | Now enforced by                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One order, its N items and 2 `pending` notifications: all or none   | One `TransactWriteItems` (at most 29 items; the limit is 100)                                                                                                                                               |
| Repeated `idempotency_key` returns the original, writes nothing     | Guard item `IDEMP#<key>` with `attribute_not_exists(PK)`. A concurrent duplicate that loses the race gets `TransactionCanceledException` on item 0 and the winner's order is returned with `created: false` |
| `order_number` = `PL-` + 6 digits, from 1000, gaps allowed          | The counter item. It advances before the transaction, so a failed write leaves a gap (accepted)                                                                                                             |
| One order line per product (`order_items_one_row_per_product`)      | Sort key `ITEM#<product_id>`, plus the duplicate check in `order.invariants.ts`                                                                                                                             |
| `orders_*_length`, `orders_email_format`, `orders_email_length`     | `order.invariants.ts` (and the Zod schema)                                                                                                                                                                  |
| `order_items_quantity_range` (1–99)                                 | `order.invariants.ts` (and the Zod schema)                                                                                                                                                                  |
| `order_items_unit_price_positive`, `order_items_strength_positive`  | `order.invariants.ts`                                                                                                                                                                                       |
| `order_items_subtotal_matches` (`unit_price × quantity`)            | `order.invariants.ts`                                                                                                                                                                                       |
| `orders_subtotal_nonnegative`, subtotal equals the sum of its lines | `order.invariants.ts`                                                                                                                                                                                       |
| `orders_discount_nonnegative`, `orders_discount_within_subtotal`    | `order.invariants.ts`                                                                                                                                                                                       |
| `orders_status_valid`, notification status and channel enums        | Types in the repositories; new orders are always `new`, new notifications always `pending`                                                                                                                  |
| `notification_log_error_length` (1000)                              | Truncated in `notification.repository.dynamodb.ts`                                                                                                                                                          |
| One notification per (order, channel)                               | Sort key `NOTIF#<channel>`                                                                                                                                                                                  |
| Slug unique, `^[a-z0-9]+(-[a-z0-9]+)*$`                             | Slug guard item; the pattern is checked when a product item is built (`entities.ts`)                                                                                                                        |
| `cost_per_mg` generated, read-only                                  | Computed in `buildProductItems`, at full precision, never taken from input                                                                                                                                  |
| `strength_unit` is `mg` or `ml`; `price_cents` integer              | Checked in `buildProductItems`                                                                                                                                                                              |
| Only `status='active' AND deleted_at IS NULL` is public (RLS)       | `isPublicProduct` in `product.query.ts`, applied to every catalog read                                                                                                                                      |
| Customer PII unreadable with any browser-reachable key              | No browser path to the table. The app reaches it only through its IAM role, scoped to one table                                                                                                             |
| Foreign key `order_items.product_id` (RESTRICT)                     | Not enforced. Order lines keep a snapshot (name, slug, strength) and the product id; products are retired with `status='archived'`, never deleted                                                           |
| Atomic rate-limit increment-and-test (`check_rate_limit`)           | One `UpdateItem ADD hits 1` returning the new count                                                                                                                                                         |
| Soft deletes                                                        | `deleted_at` is kept and copied; nothing in the app deletes a row                                                                                                                                           |

## Money

Integer cents, in attributes suffixed `_cents`, exactly as before (ADR-002). `cost_per_mg` and
`strength_mg` are display figures stored as numbers; they never enter money arithmetic.

## Rate limiting

A fixed window per salted-hash bucket. The window start is part of the key, so a new window is a new
item and nothing depends on old items being deleted. TTL on `expires_at` (window end plus one hour)
cleans up, lazily: DynamoDB can take up to about 48 hours to delete an expired item, which is
harmless.

## IAM the app role needs

`dynamodb:GetItem`, `PutItem`, `UpdateItem`, `Query`, `TransactWriteItems`, `ConditionCheckItem` and
`DescribeTable`, on the one table and `table/<name>/index/*` only. The app never scans. Every admin
product change is one `TransactWriteItems` holding the product, its slug guards and its audit item; the
admin adds no new table permission.

## How the data got here

The one-time copy from Supabase to `peptologics-prod` ran on 2026-12-02 (cutover at 04:40 UTC, every row
checked, none missing). The copy script was removed with the Supabase code; `git log` keeps it. There is
no second store to fall back to: DynamoDB has point-in-time recovery and deletion protection on.
