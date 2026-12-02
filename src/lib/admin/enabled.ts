/**
 * Whether the admin is switched on for this deployment (ADR-038).
 *
 * Pure, and free of the env module, so the rule can be unit-tested on its own. There is
 * deliberately no `ADMIN_ENABLED` variable: Amplify only passes a fixed list of variable
 * prefixes to the server, and the rule is stricter than a flag anyway. All of these must hold:
 *
 * the three Cognito settings are present (an unconfigured deployment has nothing to sign in to).
 * DynamoDB is the only data store, so there is no store condition (Stage 4, ADR-035).
 *
 * There is no production exception (removed at Stage 4, ADR-038). A deployment without the
 * three Cognito settings, production included, answers `/admin` with a 404.
 */
export interface AdminGateInput {
  NEXT_PUBLIC_COGNITO_USER_POOL_ID?: string;
  NEXT_PUBLIC_COGNITO_CLIENT_ID?: string;
  NEXT_PUBLIC_COGNITO_DOMAIN?: string;
}

export function isAdminEnabled(input: AdminGateInput): boolean {
  return (
    Boolean(input.NEXT_PUBLIC_COGNITO_USER_POOL_ID) &&
    Boolean(input.NEXT_PUBLIC_COGNITO_CLIENT_ID) &&
    Boolean(input.NEXT_PUBLIC_COGNITO_DOMAIN)
  );
}
