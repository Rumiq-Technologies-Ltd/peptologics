# Chat 18: Admin (CMS), Phase 5: Content (D35, D36, D46)

Model: **Sonnet**. Branch **`feature/admin-content`** from the latest **`staging`** (`207e7f5` or later: Supabase is
gone, DynamoDB is the only store).

**Git rules (D43, ADR-041): no pull requests, no GitHub Actions.** Commit freely on your branch. When the whole work
item is done and `npm run verify` passes, **ask the owner before pushing**. After the owner confirms, run
`npm run verify` again, then on `staging` run `git merge --no-ff feature/admin-content` with a message **without
`[skip-cd]`** (Amplify checks only the newest commit) and push **once**. Never push to `main`: the control chat
promotes `staging` to `main`.

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D22, D25, D35, D36, D39, D42, D43, **D46**),
[admin-phase5-plan.md](./admin-phase5-plan.md) (the approved plan), `docs/admin.md`, ADR-038, ADR-039,
`src/features/admin/**` (products, orders and lab reports are the patterns, including the shared admin commit
helper and the audit log), `src/lib/admin/*`, `src/lib/dynamodb/entities.ts`,
`src/features/admin/products/services/productImage.service.ts` (upload flow),
`src/features/admin/products/actions/revalidateCatalog.ts`, `src/features/admin/lab-reports/utils/coaRules.ts`,
`src/app/(site)/page.tsx`, `about/`, `contact/`, `lab-testing/`, `(legal)/*`, `src/components/layout/SiteFooter.tsx`,
`ComplianceStrip.tsx`, `src/constants/site.ts`, `src/lib/seo/*`, the two confirmation email templates.

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 (and Elora's old name) and their short
forms must not appear in code, tests, fixtures, docs, file names, or any blocklist. Use `pl3-*` / `pl2-*` /
`elora-*` slugs only.

**Real customer data:** never in commits, tests, screenshots or logs.

**Give the owner a plan first (files, data shape, which pages change rendering, risks). Build only after approval.**

## Decisions (owner, 2026-12-02, D46): don't re-ask

1. **Editable sections:** home (hero text and buttons, "how it works" steps, standards block, FAQ list), about page,
   contact page intro, lab-testing intro, the shipping promotion line, footer text. Nothing else in this phase.
2. **Legal pages** (privacy, terms, shipping, research-use-only) and the **compliance notices**: **Owner only**
   (`requireAdmin({ role: "owner" })` on pages, `mutating: true` on actions; hidden from Editors in nav and cards).
   Marketing sections: Owner and Editor.
3. **Publishing:** a save is live at once (pages refresh within about a minute, as products do, D39). Each section
   keeps its last versions; **Restore previous** in one click. No drafts or preview.
4. **Images:** only pictures inside the editable sections; today that is the standards-block picture on the home page.
   Reuse the product-image upload flow (presigned PUT to `uploads/`, server checks, WebP, CloudFront). The home hero
   stays the 3D scene; no new image slots.
5. **Google text** (titles, descriptions, Open Graph) is **not** editable in this phase.
6. **Elora link-only:** extend `isLinkOnlySlug` (and its tests, messages, docs) so `elora-*` reports are link-only
   like PL3/PL2: no PDF or image stored or shown. Check what the live `elora-5mg` data would do (it has no report
   today) and say so.

## What to build

1. **Content model:** one DynamoDB item per section (`CONTENT#<page>` / `SECTION#<name>`), versioned with the
   existing optimistic-concurrency pattern, plus a bounded version history for Restore. Zod schema per section:
   plain text only, trimmed, length limits, list limits for steps and FAQ. No HTML, no Markdown rendering.
2. **Defaults:** today's text moves into one typed defaults module per page (exact wording unchanged). A section with
   no item, or an unreadable item, renders the default; log a warning, never blank a page or fail a build.
3. **Public pages:** read content through a service (Components → Services → Repository). About, contact and legal
   pages, which are static today, revalidate every 60 seconds like home; the footer and shipping line are on every
   page. Saving calls the matching `revalidatePath` list (extend the catalog pattern). Compliance notices: one source
   for the site, share images and both confirmation emails. The home FAQ structured data must stay equal to the
   visible FAQ.
4. **Admin UI:** `/admin/content` → pages → section forms (React Hook Form + Zod, client and server), with loading,
   empty, error and success states, a version-conflict message, and Restore previous with a confirm step. Keyboard
   and screen-reader accessible; works at 375 px. Nav entry and home card ("Content").
5. **Audit log:** save and restore entries (actor, page, section, version). Store no free text beyond what the
   existing audit entries store; say what you chose.
6. **IAM / settings:** none expected (same table, same media prefixes). If you think otherwise, say so in the plan;
   the control chat makes AWS changes.
7. **Docs:** `docs/admin.md` (Content section, roles), `docs/architecture.md`, `docs/database.md` (the new items),
   CLAUDE.md only where it is now wrong, a new ADR for the content model, `coa-verification.md` (Elora link-only).

## Out of scope

- Lab-report data changes (the boss's new reports are paused), Google text, new pages, menus, layout, colours, blog.
- AWS or Amplify changes (control chat).

## Tests and checks

- `npm run verify` passes (if the format check trips on the untracked `docs/handoffs/`, run
  `npx prettier --check --ignore-unknown $(git ls-files)` and report it).
- Unit: section schemas (limits, no HTML, lists), defaults when the item is missing or invalid, version conflict,
  restore, role checks (Editor refused on legal/compliance pages and actions), `isLinkOnlySlug("elora-5mg")`.
- Component: a section form's validation messages and success state.
- After the push, on staging: every public page renders exactly as before with no edits; then, as Owner, edit and
  restore one home section, one legal page and the footer, and confirm each shows within about a minute; an Editor
  cannot open the legal/compliance forms (the owner can create a test Editor in staging Cognito, or ask the control
  chat to). Leave staging text as it was before the test.

## Report back

Commits, files changed, data shape, which pages changed rendering mode, verify output, staging checks, and anything
the control chat must do (expected: nothing in AWS; promotion to `main` with the owner's OK).
