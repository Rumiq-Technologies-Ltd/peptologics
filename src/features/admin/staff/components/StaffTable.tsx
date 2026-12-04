"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { UsersIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowActions,
} from "@/features/admin/components/DataTable";
import {
  RowActionsButton,
  RowActionsMenu,
  RowActionsSeparator,
} from "@/features/admin/components/RowActionsMenu";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import {
  changeStaffRoleAction,
  resendInviteAction,
  turnOffStaffAction,
  turnOnStaffAction,
} from "@/features/admin/staff/actions/staffActions";
import type { StaffActionResult, StaffMember } from "@/features/admin/staff/types";
import { notify } from "@/features/admin/utils/notify";
import type { AdminRole } from "@/lib/admin/roles";

import { ROLE_LABEL, TAKES_EFFECT_NOTE, roleLabel } from "./staffLabels";

type Pending =
  { kind: "role"; member: StaffMember; to: AdminRole } | { kind: "off"; member: StaffMember };

/**
 * The staff list. Resend and turn back on happen at once, with a toast once the server confirms.
 * A role change and turning someone off ask first, because they sign the person out; neither is
 * irreversible, so the confirm is neutral, not red.
 */
export function StaffTable({ members }: { members: StaffMember[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(call: () => Promise<StaffActionResult>): Promise<void> {
    setBusy(true);
    try {
      const outcome = await call();
      if (outcome.success) {
        notify.success(outcome.message);
        router.refresh();
      } else {
        notify.error(outcome.message);
      }
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  }

  function confirm(): Promise<void> {
    if (!confirming) return Promise.resolve();
    return run(() =>
      confirming.kind === "role"
        ? changeStaffRoleAction(confirming.member.id, confirming.to)
        : turnOffStaffAction(confirming.member.id),
    );
  }

  return (
    <>
      <DataTable className="min-w-[40rem]">
        <DataTableHeader>
          <DataTableHeadCell>Person</DataTableHeadCell>
          <DataTableHeadCell>Role</DataTableHeadCell>
          <DataTableHeadCell>Status</DataTableHeadCell>
          <DataTableHeadCell>Added</DataTableHeadCell>
          <DataTableHeadCell className="w-12">
            <span className="sr-only">Actions</span>
          </DataTableHeadCell>
        </DataTableHeader>
        <DataTableBody>
          {members.length === 0 ? (
            <DataTableEmpty
              columns={5}
              icon={UsersIcon}
              title="No staff yet"
              description="Use Invite staff to add the first person."
            />
          ) : (
            members.map((member) => (
              <DataTableRow key={member.id} aria-label={member.email}>
                <DataTableCell className="text-ink-950 font-medium break-all">
                  {member.email}
                  {member.isYou ? <span className="text-ink-600 font-normal"> (you)</span> : null}
                </DataTableCell>
                <DataTableCell label="Role">
                  <Badge variant="outline">{roleLabel(member.role)}</Badge>
                </DataTableCell>
                <DataTableCell label="Status">
                  <StatusBadge domain="staff" status={member.status} />
                </DataTableCell>
                <DataTableCell label="Added" hideOnPhone className="text-ink-700">
                  {member.createdAt ? <LocalTime value={member.createdAt} /> : "—"}
                </DataTableCell>
                <DataTableRowActions>
                  {member.isYou ? null : (
                    <RowActionsMenu label={`Actions for ${member.email}`}>
                      {member.status === "invited" ? (
                        <RowActionsButton
                          disabled={busy}
                          onSelect={() => void run(() => resendInviteAction(member.id))}
                        >
                          Resend invitation
                        </RowActionsButton>
                      ) : null}
                      {member.status !== "off" ? (
                        <>
                          <RowActionsButton
                            disabled={busy}
                            onSelect={() =>
                              setConfirming({
                                kind: "role",
                                member,
                                to: member.role === "owner" ? "editor" : "owner",
                              })
                            }
                          >
                            Make {member.role === "owner" ? "Editor" : "Owner"}
                          </RowActionsButton>
                          <RowActionsSeparator />
                          <RowActionsButton
                            disabled={busy}
                            onSelect={() => setConfirming({ kind: "off", member })}
                          >
                            Turn off…
                          </RowActionsButton>
                        </>
                      ) : (
                        <RowActionsButton
                          disabled={busy}
                          onSelect={() => void run(() => turnOnStaffAction(member.id))}
                        >
                          Turn back on
                        </RowActionsButton>
                      )}
                    </RowActionsMenu>
                  )}
                </DataTableRowActions>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={
          confirming?.kind === "role"
            ? `Make ${confirming.member.email} ${ROLE_LABEL[confirming.to]}?`
            : `Turn off ${confirming?.member.email ?? ""}?`
        }
        description={
          <>
            {confirming?.kind === "off"
              ? "They will not be able to sign in until you turn them back on. "
              : ""}
            {TAKES_EFFECT_NOTE}
          </>
        }
        confirmLabel={confirming?.kind === "off" ? "Turn off" : "Change role"}
        busy={busy}
        onConfirm={() => void confirm()}
      />
    </>
  );
}
