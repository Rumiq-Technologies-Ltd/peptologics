"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteStaffAction } from "@/features/admin/staff/actions/staffActions";
import { inviteStaffSchema } from "@/features/admin/staff/validation/staff.schema";
import { ADMIN_ROLES } from "@/lib/admin/roles";

import { ROLE_LABEL } from "./staffLabels";

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-[3px] outline-none";

interface Feedback {
  ok: boolean;
  message: string;
}

/** Invite someone: an email and a role. Cognito emails them; the site never sees a password. */
export function InviteStaffForm() {
  const router = useRouter();
  const emailId = useId();
  const roleId = useId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("editor");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFeedback(null);

    const parsed = inviteStaffSchema.safeParse({ email, role });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0])] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});

    setPending(true);
    try {
      const result = await inviteStaffAction(parsed.data);
      if (result.success) {
        setEmail("");
        setFeedback({ ok: true, message: result.message });
        router.refresh();
      } else {
        const first = Object.entries(result.fieldErrors ?? {})[0];
        if (first?.[1][0]) setErrors({ [first[0]]: first[1][0] });
        setFeedback({ ok: false, message: result.message });
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="border-ink-200 rounded-lg border bg-white p-5">
      <h2 className="text-ink-950 text-lg font-semibold">Invite someone</h2>
      <p className="text-ink-700 mt-1 text-sm">
        Amazon Cognito emails them a temporary password (from no-reply@verificationemail.com, so ask
        them to check spam). It lasts 3 days.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-start">
        <div className="space-y-1.5">
          <Label htmlFor={emailId}>Email address</Label>
          <Input
            id={emailId}
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${emailId}-error` : undefined}
          />
          {errors.email ? (
            <p id={`${emailId}-error`} className="text-destructive text-sm">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={roleId}>Role</Label>
          <select
            id={roleId}
            className={SELECT_CLASS}
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            {ADMIN_ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABEL[value]}
              </option>
            ))}
          </select>
          {errors.role ? <p className="text-destructive text-sm">{errors.role}</p> : null}
        </div>

        <Button type="submit" disabled={pending} className="sm:mt-[1.625rem]">
          {pending ? "Sending…" : "Send invitation"}
        </Button>
      </div>

      <div aria-live="polite" className="mt-3">
        {feedback ? (
          <p
            role={feedback.ok ? "status" : "alert"}
            className={
              feedback.ok
                ? "flex items-start gap-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900"
                : "flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
            }
          >
            {feedback.ok ? (
              <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            {feedback.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
