"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { AlertCircleIcon, UserPlusIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Field } from "@/features/admin/components/Field";
import { inviteStaffAction } from "@/features/admin/staff/actions/staffActions";
import { inviteStaffSchema } from "@/features/admin/staff/validation/staff.schema";
import { notify } from "@/features/admin/utils/notify";
import { ADMIN_ROLES, type AdminRole } from "@/lib/admin/roles";
import { cn } from "@/utils/cn";

import { ROLE_LABEL, ROLE_RIGHTS } from "./staffLabels";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

/** "Invite staff": an email and a role card. Cognito emails them; the site never sees a password. */
export function InviteStaffDialog() {
  const router = useRouter();
  const emailId = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("editor");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function handleOpenChange(next: boolean): void {
    setOpen(next);
    if (!next) {
      setEmail("");
      setRole("editor");
      setErrors({});
      setFailure(null);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFailure(null);

    const parsed = inviteStaffSchema.safeParse({ email, role });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});

    setPending(true);
    try {
      const result = await inviteStaffAction(parsed.data);
      if (result.success) {
        notify.success(result.message);
        handleOpenChange(false);
        router.refresh();
      } else {
        const first = Object.entries(result.fieldErrors ?? {})[0];
        if (first?.[1][0]) setErrors({ [first[0]]: first[1][0] });
        setFailure(result.message);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon aria-hidden="true" /> Invite staff
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Invite staff</DialogTitle>
            <DialogDescription>
              Amazon Cognito emails them a temporary password (from no-reply@verificationemail.com,
              so ask them to check spam). It lasts 3 days.
            </DialogDescription>
          </DialogHeader>

          <Field id={emailId} label="Email address" error={errors.email}>
            <Input
              id={emailId}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? `${emailId}-error` : undefined}
            />
          </Field>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Role</legend>
            <RadioGroup
              value={role}
              onValueChange={(value) => setRole(value as AdminRole)}
              aria-label="Role"
            >
              {ADMIN_ROLES.map((value) => {
                const rights = ROLE_RIGHTS[value];
                const id = `${emailId}-role-${value}`;
                return (
                  <label
                    key={value}
                    htmlFor={id}
                    className={cn(
                      "border-ink-200 flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3",
                      "has-[[data-state=checked]]:border-brand-600 has-[[data-state=checked]]:bg-brand-50",
                    )}
                  >
                    <RadioGroupItem id={id} value={value} className="mt-1" />
                    <span className="min-w-0 text-sm">
                      <span className="text-ink-950 block font-semibold">
                        {ROLE_LABEL[value]}{" "}
                        <span className="text-ink-600 font-normal">· {rights.summary}</span>
                      </span>
                      <ul className="text-ink-700 mt-1 list-disc space-y-0.5 pl-4">
                        {rights.can.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      {rights.cannot ? (
                        <span className="text-ink-600 mt-1 block">{rights.cannot}</span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </RadioGroup>
            {errors.role ? <p className="text-danger text-sm">{errors.role}</p> : null}
          </fieldset>

          {failure ? (
            <Alert tone="danger" role="alert">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {failure}
            </Alert>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              <PendingLabel pending={pending} idle="Send invitation" busy="Sending…" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
