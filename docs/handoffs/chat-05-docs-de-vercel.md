# Chat 05: Bring docs and CLAUDE.md up to date (no more Vercel)

**Model:** Sonnet · **Branch:** `docs/amplify-aws-migration` (from `staging` once the Git workstream is done, otherwise from `main`) · **ADRs:** ADR-033, ADR-034

Read [00-README.md](./00-README.md) first. Its rules apply here.

## Goal

Every statement in the docs should be **true today**, or clearly marked **planned**. Remove Vercel as the host, everywhere.

## Vercel mentions found (count per file)

`docs/deployment.md` 26 · `docs/decisions.md` 9 · `docs/tasks.md` 7 · `CLAUDE.md` 5 · `docs/architecture.md` 1 · `README.md` 1 · `.gitignore` 2 (`.vercel` entries; leaving them is harmless, so ask before removing)

Re-run `grep -rni vercel README.md CLAUDE.md docs .env.example` yourself. Other chats may change code at the same time.

## What is true now (use these facts; don't invent others)

| Topic            | Today                                                                                                        | Planned (label it "planned", linked to the ADR)                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Hosting          | AWS Amplify Hosting, `WEB_COMPUTE` (Next.js SSR), app `peptologics`, region `eu-north-1`, builds from `main` | Amplify in `us-east-1`, two branch environments, `staging` and `main`, with no dev site (ADR-033)                           |
| Database         | Supabase PostgreSQL                                                                                          | DynamoDB: a dev table (local machines only), a staging table and a prod table (ADR-035, written by the DynamoDB workstream) |
| Email            | Resend                                                                                                       | Amazon SES in `us-east-1` (ADR-037, written by the SES workstream)                                                          |
| Environment flag | `APP_ENV` (from Chat 01, ADR-032) once merged                                                                |                                                                                                                             |
| Branches         | `main` only in practice                                                                                      | `feature/*` → `staging` → `main`, with no `dev` branch (ADR-034)                                                            |
| Secrets          | Amplify environment variables                                                                                | IAM role for AWS services; any remaining secrets in Amplify env vars or SSM (control chat decides)                          |
| Previews         | Vercel previews are gone                                                                                     | Amplify branch deploys                                                                                                      |

If a fact you need isn't in this table, **ask, via the report**. Don't fill the gap with a guess.

## Git workflow facts to record (from Chat 04 and the control chat, 2026-11-24). These are now TRUE, not planned.

- Branches: only `main` (production) and `staging`. **`staging` is the default branch.** `dev` is retired (tag `archive/dev`). `fix/security-patches` is archived as tag `archive/fix-security-patches`.
- CI: `.github/workflows/ci.yml` runs on PRs to `staging` and `main`: `npm ci`, `npx next typegen`, typecheck, lint, format check, tests. **No build step yet**, because the build reads the live database. Add one after the DynamoDB workstream. A guard fails any PR into `main` whose source isn't `staging` or `hotfix/*`. Actions are pinned to commit SHAs.
- Rulesets (active, repo is public):
  - `main-protection`: no deletion, no force-push, PR required, 0 approvals (D8), required check `ci`, merge methods **merge or squash**, **not** required to be up to date (`strict: false`), so a promotion never needs a back-merge first.
  - `staging-protection`: the same, but `strict: true` (feature PRs must be up to date with `staging`). Merge methods squash or merge.
- **Feature flow:** branch `feature/*` or `fix/*` from `staging`, test locally against the dev table, PR into `staging`, `ci` green, **squash** merge. Amplify's staging site is planned (ADR-033).
- **Promotion:** PR `staging` → `main`, `ci` green, merge with a **merge commit** (never squash). First done in PR #53.
- **Hotfix:** branch `hotfix/*` from `main`, PR into `main`, `ci` green, **squash** merge. Then **back-merge `main` into `staging`** with a PR using a merge commit.
- Never commit directly to, force-push or delete `main` or `staging`; the rulesets block it.
- The dead **Vercel** GitHub App still posts a failing check on every PR. Removing it needs a GitHub org owner (Org settings → GitHub Apps → Vercel → Configure → uninstall, or set to "Only select repositories" without `peptologics`). Document this as a known issue.

## Scope

1. **`docs/deployment.md`:** rewrite it for Amplify. Keep the content that is host-independent, such as the launch checklist and the product-row and revalidation notes. Replace Vercel dashboard steps with Amplify equivalents **at the level of what and why**. Exact console clicks and CLI commands are the control chat's to supply; leave a clearly marked `TODO(control-chat)` where a precise AWS step belongs. Remove the Supabase-branching suggestion (line ~25).
2. **`CLAUDE.md`:**
   - Header lines: Deployment → AWS Amplify. Database → "Supabase PostgreSQL (migrating to DynamoDB, ADR-035)".
   - Technical Stack: Hosting, Email, Database. Mark the planned items as planned.
   - Git Workflow / Branch Strategy sections: remove `develop`/`dev` and add `staging`. Describe the PR flow `feature/*` → `staging` → `main`, local testing against the dev table, and the hotfix path: `hotfix/*` from `main` → `main`, then merge back into `staging`.
   - Deployment and Environment Variables sections: Vercel → Amplify. Note that Amplify does **not** allow env var names starting with `AWS_`.
   - Leave the rest of CLAUDE.md alone.
3. **`docs/architecture.md`, `README.md`, `docs/tasks.md`:** correct the Vercel lines. In `tasks.md`, mark Vercel-specific tasks as obsolete rather than deleting them, and add the migration workstreams (Chat 01–the Git workstream) as tasks.
4. **`docs/decisions.md`:**
   - Don't rewrite history. Append "**Superseded by ADR-033**" (or "Amended by …") to each Vercel-specific ADR.
   - Write **ADR-033**: host is Amplify in `us-east-1`. Cover context, decision, consequences, and the region move from `eu-north-1`.
   - Write **ADR-034**: the branch promotion flow, including that `main` and `staging` are protected.
5. Don't touch `docs/database.md` (the DynamoDB workstream owns it) or the email/API sections that the SES workstream will change. Note any problems you find there in your report.

## Done when

- [ ] `grep -rni vercel README.md CLAUDE.md docs` shows only history, meaning superseded ADRs and the "Vercel is no longer used" note
- [ ] Every "planned" statement links to its ADR
- [ ] `npm run format:check` passes
- [ ] PR opened. Report sent with a list of every `TODO(control-chat)` you left.
