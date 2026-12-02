# Chat 03: Rate-limit key behind Amplify CloudFront

**Model:** Sonnet · **Branch:** `hotfix/client-ip-cloudfront` from `main` · **ADR:** amend ADR-028 (no new number needed)

Read [00-README.md](./00-README.md) first. Its rules apply here.

## What the diagnostic proved (control chat, 2026-11-24)

Two requests to live `POST /api/inquiries` from one machine, **sending no `x-forwarded-for` of their own**, logged:

```json
{
  "event": "client_ip_diagnostic",
  "xffEntryCount": 2,
  "presentHeaders": ["x-forwarded-for", "cloudfront-viewer-address", "x-amzn-trace-id"]
}
```

What that means:

- Behind Amplify there are **two hops**. `x-forwarded-for` arrives as `<visitor>, <CloudFront edge>`.
- `getClientIp()` in `src/lib/security/clientIp.ts` takes the **right-most** entry, which is the **CloudFront edge address, not the visitor**. Every visitor routed through the same edge shares one rate-limit bucket. Real customers can block each other, and one spammer can fill the bucket for everyone nearby.
- `cloudfront-viewer-address` is present. CloudFront sets it itself and overwrites any value a client sends, so it can't be spoofed while the app is only reachable through CloudFront, which is how Amplify Hosting works. Its format is `IP:port`, for example `198.51.100.10:46532`. For IPv6 the port is still after the **last** colon, with no brackets.

## Scope

1. **`getClientIp(request)`:**
   - Prefer `cloudfront-viewer-address`. Strip the port by cutting at the last `:`. Validate that the result looks like an IPv4 or IPv6 address; if it doesn't, ignore it.
   - Fallback: the **second-from-right** `x-forwarded-for` entry when there are at least 2 entries. Otherwise the single entry, then `x-real-ip`, then `"unknown"`.
   - Keep it pure, with no env import.
   - Rewrite the doc comment to describe the Amplify chain and cite this evidence.
2. **Unit tests** for:
   - IPv4 and IPv6 viewer-address with port
   - a malformed viewer-address falling back
   - XFF with 1, 2 and 3 entries, where the 3-entry case is a client-sent spoof, and the result must equal the CloudFront-recorded visitor (second from right)
   - a client-sent `cloudfront-viewer-address` is **not** stripped by the test itself. Document in a comment that CloudFront overwrites it in production.
3. **Remove the temporary diagnostic:**
   - `src/lib/security/forwardingDiagnostic.ts` and its test
   - the call in `src/app/api/inquiries/route.ts`
   - `RATE_LIMIT_DIAGNOSTIC` from `src/lib/env.ts` and `.env.example`

   The control chat has already removed the variable from Amplify.

4. **`docs/decisions.md`:** append "**Amended 2026-11-24**" to ADR-028, recording the rule change and the evidence. Don't rewrite the original text.
5. `npm run verify` passes.

## Out of scope

Rate-limit thresholds, the DynamoDB rate-limit repository (DynamoDB workstream), and any AWS change.

## Done when

- [ ] PR against `main`, not merged. Report sent using the template.
- [ ] The report says how the control chat can confirm the fix after deploy. Expected answer: two quick test requests from different networks land in different buckets. Note that bucket keys are salted hashes, so this check is indirect.
