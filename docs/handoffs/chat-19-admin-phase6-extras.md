# Chat 19: Admin (CMS), Phase 6: Extras (D35, D47)

Model: **Sonnet**. Branch **`feature/admin-extras`** from the latest **`staging`** (`84a7f89` or later: Phase 5
Content is on staging, not on `main`).

**Git rules (D43, ADR-041): no pull requests, no GitHub Actions.** Commit freely on your branch. When the whole work
item is done and `npm run verify` passes, **ask the owner before pushing**. After the owner confirms, run
`npm run verify` again, then on `staging` run `git merge --no-ff feature/admin-extras` with a message **without
`[skip-cd]`** (Amplify checks only the newest commit) and push **once**. Never push to `main`: the control chat
promotes `staging` to `main`. Don't run `prettier --write` on `docs/handoffs/` (untracked control-chat notes).

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D35, D41, D42, D43, D46, **D47**),
[admin-phase6-plan.md](./admin-phase6-plan.md) (the approved plan), `docs/admin.md`, ADR-038, ADR-042,
`src/lib/admin/*` (`authorize.server.ts`, `roles.ts`, `cognito.server.ts`, `paths.ts`), `src/features/admin/**`
(products, orders, lab reports and content are the patterns: shared commit helper, audit log, role checks),
`src/features/admin/constants/adminNav.ts`, `src/app/admin/**`, `src/lib/dynamodb/entities.ts`, `docs/database.md`
(the `AUDIT#<month>` items and the order indexes).

**Naming rule (D23, D25):** the generic compound names behind PL3 and PL2 (and Elora's old name) and their short
forms must not appear in code, tests, fixtures, docs or file names. Use `pl3-*` / `pl2-*` / `elora-*` only.

**Real customer data and staff emails:** never in commits, tests, fixtures, screenshots or logs. Use
`@example.com` addresses in tests.

**Give the owner a plan first (files, data reads, the exact Cognito actions you need, risks). Build only after
approval.**

## Decisions (owner, 2026-12-02, D47): don't re-ask

1. Phase 6 = **A Staff screen**, **B Activity log screen**, **D Admin home summary**, **E Clear "No access" message**.
2. **A is Owner only and hidden from Editors completely** (nav, home card, pages, actions; the server refuses).
3. **B is Owner only.**
4. **No Settings screen** in this project. Google text is a later phase (Owner only), not now.
5. Nothing goes live in this phase: Phase 5 and 6 stay on staging until the owner says release.

## What to build

**A. Staff screen** (`/admin/staff`, Owner only)

- List staff from the Cognito pool: email, role (Owner / Editor / none), status (invited, active, turned off),
  created date. No other personal data.
- **Invite:** email + role → Cognito creates the user and emails the invitation (Cognito's own temporary password;
  the site never sees or sets a password or authenticator code).
- **Change role** Owner ↔ Editor; **turn off** and **turn back on** (disable / enable, and sign the person out
  everywhere when turned off). No hard delete from the admin.
- Guards on the server: an Owner cannot change or turn off **themself**; the **last active Owner** can never be
  demoted or turned off; email validated and normalised; a confirm step for role changes and turning off.
- Use the existing pool ID (`NEXT_PUBLIC_COGNITO_USER_POOL_ID`) and the server's IAM role (no access keys, no new
  variable). Wrap Cognito calls in one service (`StaffService` + a small Cognito client in `src/lib/admin/`), with
  timeouts and friendly errors (never Cognito's raw error text).
- **IAM:** the compute role has **no Cognito permission today**. In your plan, list the exact `cognito-idp:` actions
  you call; the control chat adds an inline policy limited to the staging pool (and prod at release). Don't touch AWS.

**B. Activity log screen** (`/admin/activity`, Owner only)

- Read the audit items already written (`AUDIT#<month>`): when, who (staff email), area (product, order, lab report,
  content, staff), what (action + the item's name or number), linking to the item where a page exists.
- Month picker (current month first), filter by person and area, paging by Query. Read only. Never a Scan.
- Staff actions from A are audited too (actor, target staff email, action, old → new role). Say in the plan whether
  storing the target's email in the audit item is needed; prefer the Cognito user id plus email only if required.

**D. Admin home summary** (Owner + Editor)

- New inquiries in the last 7 days, inquiries still `new`, active products, and the last 5 changes (Owner only;
  Editors see the counts only). Reads by key or Query on existing indexes; if a count needs a new index or a scan,
  say so in the plan instead of building it. A failed read shows a friendly message, never blanks the page.

**E. Clear "No access" message**

- An Editor who opens an Owner-only page (lab reports, legal and compliance content, staff, activity) sees a clear
  page: "Only the Owner can open this page", with a link back to the admin home. Today some Owner-only content pages
  send the Editor back to the admin home instead (found in the Phase 5 checks); make it consistent.

**Docs:** `docs/admin.md` (Staff, Activity, home summary, "How staff are added" now via the screen),
`docs/architecture.md`, `docs/database.md` (new audit entry types, any new read pattern), an ADR for staff management
through the admin, `docs/deployment.md` (the Cognito IAM permission).

## Out of scope

- AWS or Amplify changes (control chat). Settings screen. Google text. Lab-report data (paused for the boss).
- Changing how sign-in, MFA or roles work.

## Tests and checks

- `npm run verify` passes.
- Unit: staff guards (self-change refused, last Owner protected, Editor refused on every staff and activity page
  and action), invite validation, Cognito errors mapped to friendly messages, audit entries for staff actions,
  activity paging and filters, summary counts with a failed read, the No-access page for each Owner-only area.
- Component: invite form validation and success state; the confirm step.
- After the push, on staging (once the control chat has added the IAM policy): as Owner, list staff, invite a test
  address the owner names, change its role, turn it off and on; confirm each appears in Activity; as the existing
  test Editor (`editor` group), confirm Staff and Activity are hidden and refused with the No-access page. Leave
  staff as they were (ask the owner before removing anyone).

## Report back

Commits, files changed, the exact Cognito actions used, data reads, verify output, staging checks, and what the
control chat must do (expected: the staging IAM policy before testing; prod policy at release).
