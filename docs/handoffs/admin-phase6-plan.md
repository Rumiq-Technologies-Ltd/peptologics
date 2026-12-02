# Admin Phase 6 plan: Extras (D35, D47)

Owner: control chat (plan) + one worker chat (code). Status: **approved 2026-12-02 (D47)**. Code: [Chat 19](./chat-19-admin-phase6-extras.md).
Phase 5 (Content) stays on staging; it is not released to live (owner, 2026-12-02). Phase 6 builds on top of it on
staging. Lab-report changes from the boss's new reports stay **paused**.

D35 names Phase 6 only as "Extras" and says the Owner alone has "Settings and staff". What goes in is the owner's
choice; the items below are candidates, not decisions.

## Owner choices (2026-12-02)

1. Phase 6 = **A + B + D + E** (the recommended set).
2. **C (Google text)**, later as Phase 7: **Owner only**.
3. **A (Staff screen)**: **hidden** from Editors completely (nav, home card, pages, actions).
4. **F (Settings)**: **not wanted** in the project. Build settings (inquiry inbox, sender and contact addresses) stay in Amplify, changed by the control chat.

## Candidates

| #   | Item                          | What staff get                                                                                                                                                           | Who                     | AWS change                                                                                  | Size   |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------- | ------ |
| A   | **Staff screen**              | List staff, invite someone (they get the Cognito email), change Owner ↔ Editor, turn someone off and back on. Today only the control chat can do this.                   | Owner only              | Yes: the site's role gets permission to manage users in its own sign-in pool only. Cost $0. | Medium |
| B   | **Activity log screen**       | Read the audit log already being written: who changed which product, order, report or section, and when, by month, filtered by person or area. Read only.                | Owner only              | None                                                                                        | Small  |
| C   | **Google text**               | Edit each page's and each product's Google title, description and share text (deferred from Phase 5). Code text stays the default.                                       | Owner + Editor (to say) | None                                                                                        | Medium |
| D   | **Admin home summary**        | The admin home shows new inquiries this week, inquiries waiting for a reply, active products, and the last few changes.                                                  | Owner + Editor          | None                                                                                        | Small  |
| E   | **Clear "No access" message** | An Editor who opens an Owner-only page sees "Only the Owner can open this page" instead of being sent back to the admin home (found in the Phase 5 checks).              | Everyone                | None                                                                                        | Tiny   |
| F   | **Settings**                  | Needs the owner's list. Example: which inbox gets inquiry emails. These are build settings today, so moving them into the admin is a bigger change; not recommended now. | Owner only              | Depends                                                                                     | ?      |

## AWS state for A (checked 2026-12-02, read-only)

The staging compute role `peptologics-amplify-compute-staging` has only `dynamodb-staging-table-only` and
`s3-media-staging-only`: **no Cognito permission yet**. The pool ID is already in `NEXT_PUBLIC_COGNITO_USER_POOL_ID`,
so no new variable. After the worker's plan names the exact actions, the control chat adds one inline policy limited
to the staging pool ARN (owner's OK first), and the same for prod at release time.

## Delivery and risks

- One work item, one push to staging (D43); owner tests on staging; release to live together with Phase 5 when the
  owner says so.
- Staff screen (A) is the sensitive part: Owner only, enforced on the server; an Owner cannot remove or demote the
  last Owner, nor themself; every change goes in the audit log; passwords and authenticator codes are never seen by
  the site (Cognito sends the invite). The IAM permission is limited to the one pool per environment (control chat,
  with the owner's OK).
- No new AWS services. DynamoDB reads only for B and D (by key or Query, never a scan).
