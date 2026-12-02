# Chat 12: Admin (CMS), Phase 2: Products

Model: **Sonnet**. Branch **`feature/admin-products`** from the latest **`staging`**. One PR into `staging` (squash). Don't merge it yourself: the control chat merges. Live only after Stage 4 (D35).

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D23, D25, D26, D35–D37), `docs/admin.md`, ADR-038, `src/lib/admin/*`, `src/features/admin/*`, `src/features/products/**`, `src/lib/dynamodb/entities.ts`, `src/app/(site)/products/**`, `src/app/api/revalidate/route.ts`, `next.config.ts` (the redirects), `scripts/migrate-supabase-to-dynamodb.ts`.

**Give the owner a plan first (files, data changes, the open technical choices below, risks). Build only after approval.**

## Decisions (owner): don't re-ask

- **D35:** admin on DynamoDB only. Owner and Editor can both manage products. Every change is checked on the server with `requireAdmin({ role: "editor", mutating: true })` and **written to the audit log** (who, what, before → after for the changed fields).
- **D37 (2026-11-28):** **no hard delete.** "Delete" means **archive** (status `archived`, hidden from the shop, restorable). Matches CLAUDE.md "Soft Deletes".
- **D23 / D25:** PL3 and PL2 keep those names. The admin must not reintroduce the old compound names. Don't put those names anywhere in code or tests, not even in a blocklist.

## What to build

1. **Products list** at `/admin/products`, like Shopify's.
   - A table with image, name, strength, price, status (Active / Out of stock / Archived), featured, and display order.
   - Search by name, filter by status and category, sort. Fast for ~30 products: no paging needed yet, but don't block it later.
2. **Add and edit product** at `/admin/products/new` and `/admin/products/[id]`.
   - Fields: name, slug (generated from name + strength, editable, validated against the existing `SLUG_PATTERN`, unique), description, category (`peptide | blend | cosmetic | supply`), strength and unit (`mg | ml`), price, status, featured, display order, image.
   - Cost per mg is calculated, never typed in.
   - React Hook Form + Zod, with **one schema shared by the client and the server action**.
   - Use a `version` attribute (optimistic locking): if someone else saved in the meantime, show "This product changed since you opened it. Reload."
3. **Archive and restore:** a button with a confirm dialog. Archived products disappear from the shop, the sitemap and search, and come back on restore.
4. **Image upload.**
   - The browser uploads straight to **S3 via a presigned PUT URL** made by a server action.
   - Validate type (JPEG, PNG or WebP only), size (≤ 5 MB) and square-ish dimensions on the server after upload.
   - Images are served through **CloudFront** and shown with `next/image` (add a `remotePatterns` entry).
   - Keep the existing `public/products/*` images working: `image_url` may be either a site path or a CloudFront URL.
   - The control chat creates the bucket and CloudFront. **Tell the control chat exactly what you need** (bucket name pattern, key prefix such as `products/`, the CORS rules for the browser PUT, the env var names). Env vars must use a prefix the build spec already passes: `NEXT_PUBLIC_` is fine for the public CloudFront domain. The bucket name can be server-side under an allowed prefix; propose one. **No new prefix without asking.**
5. **Changes show on the site within seconds.**
   - After every save, revalidate the affected pages: the product page, `/products`, `/`, `/lab-testing` and the sitemap.
   - **New products are the hard part.** Product pages use `dynamicParams = false` (read the long comment in `src/app/(site)/products/[slug]/page.tsx` about the cached-200 `notFound()` problem). **Propose** how a new product gets a page without a manual rebuild. Options:
     - (a) a correct `dynamicParams = true` setup that keeps real 404s;
     - (b) triggering an Amplify rebuild through an incoming webhook (the control chat would create it; about 5 minutes per new product);
     - (c) something better.
   - Recommend one with the reasons.
6. **Slug changes keep old links working (D26).**
   - When a slug changes, store a permanent redirect (old slug → new slug) in DynamoDB and serve it, so links and Google keep working.
   - Move the 5 hard-coded redirects from `next.config.ts` into that store **only if** that works with the naming rule (the old slugs would then live in data, not code: the owner prefers that). Say what you propose.
   - Keep the slug-guard item behaviour from `entities.ts`. A slug can never point at two products.
7. **Display order and featured:** reorder with up/down buttons (accessible; drag-and-drop optional) and a featured toggle. The home page shows the first 3 featured (D32).
8. **Audit:** log `product_created`, `product_updated` (changed fields with before/after values), `product_archived`, `product_restored`, `product_image_uploaded`. No customer data is involved.

**Out of scope:** COAs (Phase 4), orders (Phase 3), discounts, bulk import/export, and stock quantities (status only, for now).

## Data and migrations

- Products already live in DynamoDB on staging (`peptologics-staging`). The admin edits them there. Supabase isn't touched (production stays on Supabase until Stage 4; the admin is off there).
- Any new attributes (`version`, redirect items) go through `entities.ts` and must also work in `scripts/migrate-supabase-to-dynamodb.ts`, so the Stage 4 copy produces valid items.
- The compute role already has `GetItem`, `PutItem`, `UpdateItem`, `Query`, `TransactWriteItems` and `ConditionCheckItem` on the staging table. If you need anything else, say so.

## Tests and checks

- **Unit:** the schema, slug generation and uniqueness, the optimistic-lock conflict, archive/restore, the audit diff, redirect resolution, and upload validation (type, size, dimensions).
- **Component:** the list, filters, form errors, the archive confirm dialog, keyboard and mobile behaviour.
- **e2e:** signed out, `/admin/products` redirects to sign-in. The signed-in flows are verified by the control chat on staging with the Owner account.
- `npm run verify`, plus screenshots at desktop and 375 px.

## Report back

Use the template in `00-README.md`. Include the PR link, the AWS needs (exact list), the env vars, the approach chosen for new-product pages, and anything not verified.
