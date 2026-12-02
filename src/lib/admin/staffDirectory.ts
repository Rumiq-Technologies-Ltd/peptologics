import type { AdminRole } from "./roles";

/**
 * The staff directory port (ADR-043). Pure types and one error class, so `StaffService` and its
 * tests never import the AWS SDK. Cognito's implementation is in `cognitoStaff.server.ts`.
 */

export type StaffStatus = "invited" | "active" | "off";

/** What the Staff screen may know about a person: nothing beyond this. */
export interface StaffUser {
  /** The Cognito username, used for the admin calls. Never shown. */
  id: string;
  /** Cognito's stable user id, used to tell "this is me" and for the audit target. */
  sub: string;
  email: string;
  /** Null when the person is in neither group. An Owner who is also an Editor is an Owner. */
  role: AdminRole | null;
  /** Every admin group they are in (two only when both were set by hand). */
  groups: AdminRole[];
  enabled: boolean;
  status: StaffStatus;
  /** ISO 8601, UTC. */
  createdAt: string | null;
}

export interface StaffDirectory {
  listUsers(): Promise<StaffUser[]>;
  /** Creates the user and has Cognito email the invitation. Returns the new ids. */
  invite(email: string, role: AdminRole): Promise<{ id: string; sub: string }>;
  /**
   * Cognito sends the invitation again and resets the temporary password's time. Takes the email,
   * not the user id: in a pool that signs in by email, AdminCreateUser only accepts an email as
   * the username, and it finds the existing person by it.
   */
  resendInvite(email: string): Promise<void>;
  /** Puts the person in `role` and removes them from the groups in `currentRoles` that differ. */
  setRole(id: string, role: AdminRole, currentRoles: readonly AdminRole[]): Promise<void>;
  disable(id: string): Promise<void>;
  enable(id: string): Promise<void>;
  signOutEverywhere(id: string): Promise<void>;
}

export type StaffDirectoryErrorKind =
  | "exists"
  | "not_found"
  | "invalid"
  | "throttled"
  | "denied"
  /** The person was created but could not be given a role. */
  | "partial"
  | "unavailable";

/** A directory failure. `detail` is Cognito's error name only, for the log, never for a user. */
export class StaffDirectoryError extends Error {
  constructor(
    readonly kind: StaffDirectoryErrorKind,
    readonly operation: string,
    readonly detail: string,
  ) {
    super(`staff directory ${operation} failed (${kind})`);
    this.name = "StaffDirectoryError";
  }
}
