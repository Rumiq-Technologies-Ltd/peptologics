# Chat 12 follow-up 1: product pages don't refresh after an admin save (staging)

Model: **Sonnet**. Branch **`fix/admin-product-page-revalidation`** from the latest **`staging`** (PR #82 is merged as `c371dd0`). One PR into `staging` (squash). Don't merge it yourself: the control chat merges.

**Give the owner a short plan (root cause, fix, how you'll prove it) before changing code.**

## What the control chat found on staging (2026-11-28, build 22+)

Verified working: create → webhook build → new page 200 with the CloudFront image; image upload (re-encoded WebP, `uploads/` object deleted, nosniff, immutable cache); edit; slug rename → old slug **308** to the new one; unknown slug **404**; archive/restore in the list; `/products`, `/` and the sitemap refresh after a save; audit items (`product_created`, `product_image_uploaded`, `product_updated` with from/to).

**Broken: the product page itself is not refreshed by `revalidatePath`.**

| Step                                                                      | Result                                                                                                                        |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Price $12 → $13 saved in the admin                                        | `/products` shows $13 at once (`x-nextjs-cache: MISS`, then fresh)                                                            |
| `/products/test-product-renamed-5mg`, 4 requests over 40 s after the save | Still $12, `x-nextjs-cache: HIT`, `age` rising (152 → 183 s), `cache-control: s-maxage=3600, stale-while-revalidate=31532400` |
| Same product archived                                                     | Its page still served 200 with the product, `robots: index, follow`, from the cache                                           |

So on Amplify a product edit appears on its page only after the hourly ISR window, and an archived product stays visible on its own page for up to an hour (then the cached-200 `notFound()` problem in the page's long comment may apply). Spike check 5 passed under `next start`, so this is Amplify-specific.

## What to do

1. **Find the root cause.**
   - Why do `/products` and `/` refresh but `/products/[slug]` doesn't?
   - Check the exact path string passed to `revalidatePath` against the built route (`/products/[slug]` with `"page"`, versus the concrete path).
   - Check whether build-time prerendered pages are served from a cache layer that `revalidatePath` doesn't reach on Amplify.
   - Check whether `dynamicParams = false` changes this.
   - Use Amplify's documented Next.js ISR and revalidation behaviour (cite it).
2. **Fix it** so that, on staging:
   - an edit shows on the product page within seconds;
   - an archived product's page returns a real 404 (or another not-cached non-200 that you justify), not a cached 200.

   If the only reliable fix needs AWS changes (for example a CloudFront invalidation), say exactly what, and the control chat decides.

3. **Two small fixes in the same PR:**
   - `imageUrl` validation: accept only `/products/<file>` site paths (no `//`) or URLs that start with `NEXT_PUBLIC_MEDIA_BASE_URL + "/products/"`. Today any `https://` URL, and a protocol-relative `//host/...`, pass.
   - After **Add product** succeeds, the browser stays on `/admin/products/new` (the form turns into "Save changes"). Navigate to `/admin/products/<id>` instead, so a reload doesn't show an empty form.
4. **Tests:** unit tests for the new `imageUrl` rule, and whatever proves the revalidation paths. `npm run verify`.

## Facts you need

- Staging test product: id `64de0030-6c15-44ea-86cc-36c112a5c546`, slug `test-product-renamed-5mg` (retired slug `test-product-5mg`), currently **archived**. Use it; don't create more products (each create starts a build).
- Staging has no `REVALIDATE_SECRET`, so `/api/revalidate` can't be tested there unless you ask the control chat to add one.

## Report back

Use the template in `00-README.md`: the root cause with evidence, the fix, the PR link, and anything the control chat must verify on staging.
