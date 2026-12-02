"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  changeStaffRoleAction,
  resendInviteAction,
  turnOffStaffAction,
  turnOnStaffAction,
} from "@/features/admin/staff/actions/staffActions";
import type { StaffActionResult, StaffMember } from "@/features/admin/staff/types";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import type { AdminRole } from "@/lib/admin/roles";

import { ROLE_LABEL, STATUS_LABEL, TAKES_EFFECT_NOTE, roleLabel } from "./staffLabels";

type Pending =
  { kind: "role"; member: StaffMember; to: AdminRole } | { kind: "off"; member: StaffMember };

/** The staff list with its row actions. Role changes and turning someone off ask first. */
export function StaffTable({ members }: { members: StaffMember[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<StaffActionResult | null>(null);

  async function run(call: () => Promise<StaffActionResult>): Promise<void> {
    setBusy(true);
    setResult(null);
    try {
      const outcome = await call();
      setResult(outcome);
      if (outcome.success) router.refresh();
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
    <section aria-labelledby="staff-heading">
      <h2 id="staff-heading" className="text-ink-950 text-lg font-semibold">
        Staff
      </h2>

      <div aria-live="polite" className="mt-2">
        {result ? (
          <p
            role={result.success ? "status" : "alert"}
            className={
              result.success
                ? "flex items-start gap-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900"
                : "flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            }
          >
            {result.success ? (
              <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            {result.message}
          </p>
        ) : null}
      </div>

      {members.length === 0 ? (
        <p className="text-ink-700 mt-3 text-sm">No staff yet. Invite someone above.</p>
      ) : (
        <div className="border-ink-200 mt-3 overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Staff accounts</caption>
            <thead className="bg-ink-50 text-ink-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Email
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Role
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Created
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-ink-200 divide-y">
              {members.map((member) => (
                <tr key={member.id}>
                  <th scope="row" className="text-ink-950 px-4 py-3 font-medium break-all">
                    {member.email}
                    {member.isYou ? <span className="text-ink-600 font-normal"> (you)</span> : null}
                  </th>
                  <td className="px-4 py-3">{roleLabel(member.role)}</td>
                  <td className="px-4 py-3">{STATUS_LABEL[member.status]}</td>
                  <td className="px-4 py-3">
                    {member.createdAt ? <LocalTime value={member.createdAt} /> : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {member.isYou ? null : (
                      <div className="flex flex-wrap justify-end gap-2">
                        {member.status === "invited" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => run(() => resendInviteAction(member.id))}
                          >
                            Send invitation again
                          </Button>
                        ) : null}
                        {member.status !== "off" ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                setConfirming({
                                  kind: "role",
                                  member,
                                  to: member.role === "owner" ? "editor" : "owner",
                                })
                              }
                            >
                              Make {member.role === "owner" ? "Editor" : "Owner"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => setConfirming({ kind: "off", member })}
                            >
                              Turn off
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => run(() => turnOnStaffAction(member.id))}
                          >
                            Turn back on
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirming?.kind === "role"
                ? `Make ${confirming.member.email} ${ROLE_LABEL[confirming.to]}?`
                : `Turn off ${confirming?.member.email ?? ""}?`}
            </DialogTitle>
            <DialogDescription>
              {confirming?.kind === "off"
                ? "They will not be able to sign in until you turn them back on. "
                : ""}
              {TAKES_EFFECT_NOTE}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={confirming?.kind === "off" ? "destructive" : "default"}
              disabled={busy}
              onClick={() => void confirm()}
            >
              {confirming?.kind === "off" ? "Turn off" : "Change role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
