# Chat 04: Branch cleanup and the `staging` → `main` workflow

**Model:** Sonnet (Haiku is enough for the read-only listing in Step 1) · **Repo:** `Rumiq-Technologies-Ltd/peptologics`

Read [00-README.md](./00-README.md) first. Its rules apply here. **Every destructive step (branch deletion, protection changes, changing the default branch) needs the owner's explicit go-ahead for that exact list or command.**

## Current state (as of 2026-11-23)

- Local: `main` only, clean.
- Remote: `main`, `dev`, plus 15 others: `chore/deployment`, `chore/next-16-4-upgrade`, `experiment/brand-color-typography`, `feat/ui-pause-controls-and-motion`, `feature/cart`, `feature/design-system-and-disclaimer-gate`, `feature/hero-3d-model`, `feature/inquiry-submission`, `feature/seo-and-metadata`, `fix/bugs-security-and-accessibility`, `fix/catalog-pricing-and-header-logo`, `fix/production-env-guards`, `fix/security-patches`, `refactor/remove-whatsapp`, `test/critical-paths`.
- `origin/dev` is **58 commits behind `main` and 0 ahead** (last commit 2026-10-01), so everything on it is already in `main`. **It is being retired** (D12: there is no `dev` branch in the new flow).
- **No `.github/` directory**, so there is no CI and nothing for branch protection to require yet.
- Merges to `main` are squash or merge commits. **A squash-merged branch does not show as merged** under `git branch --merged`; check for a merged PR as well.

## Target workflow

- Developers test locally (`npm run dev`) against the dev (dummy) table. There is no `dev` branch and no dev site (D12).
- `feature/*`, `fix/*` → PR → **`staging`**: the staging table, Amplify staging site, QA and boss approval.
- `staging` → PR → **`main`**: production, live DB. The only way into `main`.
- Hotfix: `hotfix/*` from `main` → PR → `main`, then merge `main` back into `staging`.
- Amplify auto-builds the two branches. The control chat connects them.

## Steps

### 1. Inventory (read-only)

- `git fetch --prune origin`
- For each remote branch, print: last commit date, author, ahead/behind counts against `origin/main` (`git rev-list --left-right --count origin/main...origin/<b>`), and its PR state (`gh pr list --state all --head <b> --json number,state,mergedAt,title`).
- Classify each branch as:
  - **A**: merged (PR merged, or 0 ahead)
  - **B**: unmerged but stale (no commits for more than 30 days, no open PR)
  - **C**: active or open PR
- **Report the table to the owner and stop.**

### 2. Cleanup (only the branches the owner approves)

- Archive before deleting, so nothing is lost: `git tag archive/<branch> origin/<branch>` then `git push origin archive/<branch>`, for every B branch. A branches are already in `main`.
- `git push origin --delete <branch>` for each approved branch only. Never `main` or `staging`.

### 3. Create the branches

- Retire `dev`: first re-check it is still 0 ahead of `main` (if not, stop and report). Then `git tag archive/dev origin/dev`, `git push origin archive/dev`, and `git push origin --delete dev`, with the owner's go-ahead.
- Create `staging`: `git push origin origin/main:refs/heads/staging`.
- Default branch → `staging`, so new PRs target it automatically: `gh repo edit Rumiq-Technologies-Ltd/peptologics --default-branch staging`. Needs repo admin; owner approval first.

### 4. CI (proposal: ask before adding)

- `.github/workflows/ci.yml`: runs on PRs to `staging` and `main`. Steps: Node LTS, `npm ci`, then `npm run verify`. `verify` already runs typecheck, lint, format check, tests and build.
- The build needs env vars to pass `src/lib/env.ts`. Use **non-secret placeholder values in the workflow**, with `APP_ENV` unset so the production refines don't fire. Never put real secrets in CI for now.

### 5. Protection (after CI exists, so there is a check to require)

Prefer a **repository ruleset** (`gh api repos/Rumiq-Technologies-Ltd/peptologics/rulesets -X POST --input ruleset.json`) over classic branch protection. Show the owner the JSON before sending it.

- **`main`:** PR required · **0 required approvals** (D8: Fasih is the only approver, and GitHub won't let you approve your own PR) · required status check `ci` · up-to-date before merge · no force-push · no deletion · squash merge only · **restricted to PRs from `staging` and `hotfix/*`**. Rulesets can't restrict by source branch, so enforce that in the workflow by failing the PR check if `github.head_ref` isn't `staging` or `hotfix/*`. Say so in the plan.
- **`staging`:** PR required · status check `ci` · no force-push · no deletion.
- Note: rulesets on a **private** org repo need GitHub Team or Enterprise. If the API refuses, report it; don't work around it.

### 5b. Remove the dead Vercel integration (owner approval first)

Every PR shows a failing **Vercel** status check ("account deployment blocked"). Vercel is no longer used (ADR-033), and the failure makes every PR look broken. List the repo's installed GitHub Apps and webhooks (`gh api repos/Rumiq-Technologies-Ltd/peptologics/hooks`; GitHub Apps are listed under the org's installations) and report what you find. Removing the Vercel app may need org-owner rights. If you can't remove it, say who must, and where (Org settings → GitHub Apps → Vercel → Configure → remove this repository). Don't remove anything else.

Also include these already-merged hotfix branches in the Step 1 table: `hotfix/app-env-flag` (#48), `hotfix/security-patches` (#49), `hotfix/client-ip-cloudfront` (#50).

### 6. Docs

Hand the final workflow details to the Docs workstream, through the report, for ADR-034 and CLAUDE.md. Don't edit docs yourself.

## Done when

- [ ] The step 1 table was delivered and approved, and only approved branches were deleted; archive tags were pushed for B branches
- [ ] `staging` exists (created from `main`). `dev` is archived as a tag and deleted. The default branch is `staging`.
- [ ] The CI workflow is merged (if approved) and green on a test PR
- [ ] Rulesets are active. The report includes the `gh api .../rulesets` output.
- [ ] Report sent.
