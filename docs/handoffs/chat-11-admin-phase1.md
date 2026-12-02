# Chat 11: Admin (CMS), Phase 1: foundation

Model: **Sonnet**. Branch **`feature/admin-foundation`** from the latest **`staging`**. One PR into `staging` (squash). Don't merge it yourself: the control chat merges. **The admin stays off production until Stage 4** (D35).

Read first: `CLAUDE.md`, `docs/handoffs/00-README.md` (rules, D35, D36), `docs/deployment.md` (the Amplify env-prefix rule), `src/lib/env.ts`, `src/lib/dynamodb/*`, `src/services/container.ts`, `src/lib/security/*`, `next.config.ts`, `src/app/robots.ts`, `src/app/sitemap.ts`.

**Give the owner a plan first (files, packages, the ADR text, risks). Build only after approval.** This phase sets the security model for everything after it, so be careful and explicit.

## Decisions (owner, 2026-11-27): don't re-ask

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D35 | Shopify-style admin at **`/admin`**, on **DynamoDB only**, built and tested on staging now and live after Stage 4. Roles: **Owner** (everything) and **Editor** (products, content, orders; no settings or staff). Login: **email + password + authenticator-app code (TOTP)**, through **Amazon Cognito**, with **no public sign-up**. Phase order: 1 foundation → 2 Products → 3 Orders → 4 Lab reports → 5 Content → 6 Extras. |
| D36 | Page editing (Phase 5) uses **fixed sections**: text and images in set places, not a drag-and-drop builder. It doesn't affect Phase 1.                                                                                                                                                                                                                                                                                            |

## Phase 1 scope (this chat)

1. **Login with Cognito managed login.**
   - Authorization-code flow with PKCE, and sessions in **httpOnly, Secure, SameSite cookies**: no tokens in localStorage.
   - Recommended library: **`aws-amplify` + `@aws-amplify/adapter-nextjs`**, using its server-side auth route handlers (`createAuthRouteHandlers`) for sign-in, sign-in callback, sign-out and the sign-out callback, configured for httpOnly cookies.
   - Verify tokens on the server with **`aws-jwt-verify`** (`iss`, `client_id`, `token_use`, `exp`).
   - If you prefer a different, equally maintained approach, propose it in the plan with the reasons. These are the first new dependencies in a while, so justify them (CLAUDE.md, Dependency Security).
   - MFA, password rules and "no self sign-up" are enforced by Cognito (the control chat configures the pool). The app must not offer any sign-up path.
2. **Roles from Cognito groups.**
   - Use the `cognito:groups` claim: `owner` or `editor`. A signed-in user in neither group gets "No access".
   - One typed helper (`requireAdmin({ role })`) used by **every** admin page, server action and route.
   - The UI hides what a role can't use, but **the server enforces it** (CLAUDE.md, Authorization).
3. **Protection layers.**
   - `proxy.ts` (Next 16's middleware) redirects unauthenticated `/admin/**` requests to sign-in. It's a convenience, not the security boundary.
   - The real check is `requireAdmin` on the server, on every request.
   - `/admin` is `noindex, nofollow`, left out of the sitemap, and disallowed in `robots.ts`.
   - Admin pages are dynamic (never cached or prerendered).
   - Security headers on `/admin`: CSP, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`.
   - Server actions and routes check the origin. Login is rate-limited by Cognito.
4. **The `/admin` layout: Shopify-style.**
   - Left sidebar: Home, Products, Orders, Lab reports, Content, Discounts, Customers, Settings. Items not built yet show "Coming soon" and are disabled. Settings is shown only to Owners.
   - Top bar with the user's email, role and Sign out. A Home page saying "Welcome" with placeholder cards.
   - Accessible and responsive: the sidebar collapses on mobile.
   - Use the existing shadcn/ui components and design tokens.
5. **Audit log.**
   - Write one DynamoDB item per admin action (`AUDIT#<yyyy-mm>` / timestamp + id: who, role, action, target, when, request id), added to `entities.ts` like the other entities.
   - Phase 1 logs **sign-in, sign-out and access denied**. Later phases log every change.
   - No personal data beyond the staff email.
6. **Config.**
   - Use only names the Amplify build spec already passes to the server: **`NEXT_PUBLIC_COGNITO_USER_POOL_ID`**, **`NEXT_PUBLIC_COGNITO_CLIENT_ID`**, **`NEXT_PUBLIC_COGNITO_DOMAIN`** (none of these are secrets).
   - Add a server-only `ADMIN_ENABLED` flag, defaulting to off. It needs a passing prefix: propose one, or use `APP_ENV`-based gating. **Don't add a new prefix without asking.**
   - With the admin disabled, `/admin` returns 404, so production can't expose it before Stage 4.
   - Validate everything in `src/lib/env.ts` (Zod), and update `.env.example`.
7. **Docs.** Add `docs/admin.md` (how to sign in, the roles, how staff are added, the audit log) and a new ADR in `docs/decisions.md` covering auth, roles and the admin boundary.

**Out of scope:** product, order and content editing (Phases 2–6); a staff-management UI (staff are added by the control chat for now); production.

## AWS (control chat does this; not you)

The control chat creates a **staging Cognito user pool** with: admin-only user creation, TOTP MFA required, a 12+ character password policy, `owner`/`editor` groups, a public app client (no secret, code + PKCE, refresh-token rotation and revocation on), and a managed-login domain. Callback URLs:

- `https://staging.d10n0qgtlyryh5.amplifyapp.com/api/auth/sign-in-callback`
- `http://localhost:3000/api/auth/sign-in-callback`

and the matching sign-out URLs. **Tell the control chat the exact callback paths your route handlers use, in your plan**, so the pool matches. A separate production pool comes with Stage 4.

## Tests and checks

- **Unit:** `requireAdmin` (no session, no group, editor vs owner), the env validation, the audit-item builder, and `/admin` returning 404 when disabled.
- **Component:** the sidebar per role, plus keyboard and mobile behaviour.
- **e2e:** signed out, `/admin` redirects to sign-in. Signed-in flows are verified manually by the control chat on staging, using a test user.
- `npm run verify`, plus screenshots at desktop and 375 px.

## Report back

Use the template in `00-README.md`. Include the PR link, the new packages with their versions, the exact env vars and callback URLs, and anything not verified.
