"use client";

import { useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { AlertCircleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Field } from "@/features/admin/components/Field";
import type { CoaActionResult } from "@/features/admin/lab-reports/actions/actionResult";
import {
  addReportAction,
  updateReportAction,
} from "@/features/admin/lab-reports/actions/coaActions";
import type { AdminCoaReport } from "@/features/admin/lab-reports/types";
import {
  LAB_CODE_EXAMPLES,
  MAX_PREVIOUS_LABEL_LENGTH,
  OTHER_LAB,
  type ReportLab,
} from "@/features/admin/lab-reports/utils/coaRules";
import {
  coaReportInputSchema,
  previousLabelSchema,
  toFieldErrors,
} from "@/features/admin/lab-reports/validation/coaReport.schema";
import { COA_LABS } from "@/features/coa/constants/labs";
import { cn } from "@/utils/cn";

import { CoaFileField } from "./CoaFileField";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

interface FormValues {
  labId: ReportLab | "";
  reportCode: string;
  lot: string;
  purity: string;
  file: string;
  previousLabel: string;
}

interface CoaReportDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called with the saved result, so the page can refresh and show the message. */
  onDone: (result: CoaActionResult) => void;
  productId: string;
  productName: string;
  linkOnly: boolean;
  uploadEnabled: boolean;
  /** Absent when adding a report. */
  report?: AdminCoaReport;
}

function toValues(report: AdminCoaReport | undefined): FormValues {
  return {
    labId: report ? (report.labId ?? OTHER_LAB) : "",
    reportCode: report?.reportCode ?? "",
    lot: report?.lot ?? "",
    purity: report?.purity ?? "",
    file: report?.file ?? "",
    previousLabel: report?.previousLabel ?? "",
  };
}

/** Runs the same schema the server runs, mapping each issue onto its field. */
const baseResolver: Resolver<FormValues> = async (values) => {
  const parsed = coaReportInputSchema.safeParse({
    ...values,
    file: values.file || undefined,
  });
  const label = previousLabelSchema.safeParse(values.previousLabel);

  const errors: Record<string, { type: string; message: string }> = {};
  if (!parsed.success) {
    for (const [field, messages] of Object.entries(toFieldErrors(parsed.error))) {
      errors[field] = { type: "validation", message: messages[0] ?? "Check this field." };
    }
  }
  if (!label.success) {
    errors.previousLabel = { type: "validation", message: label.error.issues[0]?.message ?? "" };
  }

  return Object.keys(errors).length === 0
    ? { values, errors: {} }
    : { values: {}, errors: errors as never };
};

/** Adds a report to a product, or edits the lot, purity and file of an existing one. */
export function CoaReportDialog({
  open,
  onClose,
  onDone,
  productId,
  productName,
  linkOnly,
  uploadEnabled,
  report,
}: CoaReportDialogProps) {
  const editing = report !== undefined;
  const [summary, setSummary] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: toValues(report),
    // The lab and code of an existing report never change, so they come from the report itself.
    resolver: (values, context, options) =>
      baseResolver(
        report
          ? { ...values, labId: report.labId ?? OTHER_LAB, reportCode: report.reportCode ?? "" }
          : values,
        context,
        options,
      ),
  });

  const watchedLab = useWatch({ control, name: "labId" });
  const labId = report ? (report.labId ?? OTHER_LAB) : watchedLab;
  const isOther = labId === OTHER_LAB;
  const codeExample = labId && labId !== OTHER_LAB ? LAB_CODE_EXAMPLES[labId] : undefined;

  async function onSubmit(values: FormValues): Promise<void> {
    setSummary(null);

    const payload = {
      labId,
      reportCode: values.reportCode,
      lot: values.lot,
      purity: values.purity,
      file: values.file,
      previousLabel: values.previousLabel,
    };
    const result = report
      ? await updateReportAction(productId, report.id, report.version, payload)
      : await addReportAction(productId, payload);

    if (result.success) {
      onDone(result);
      return;
    }

    for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
      setError(field as keyof FormValues, { type: "server", message: messages[0] });
    }
    setSummary(result.message);
    if (result.code === "VERSION_CONFLICT") onDone(result);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isSubmitting && onClose()}>
      <DialogContent
        className="max-h-[92svh] overflow-y-auto sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          // Editing: the code is read-only, so start on the first thing that can change.
          if (!editing) return;
          event.preventDefault();
          document.getElementById("coa-lot")?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{editing ? "Edit lab report" : "Add a lab report"}</DialogTitle>
          <DialogDescription>
            {productName}.{" "}
            {editing
              ? "You can change the lot, purity and file. The lab and code never change: add a new report instead."
              : "The code is saved exactly as typed."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {summary ? (
            <p role="alert" className="text-danger flex items-start gap-2 text-sm">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {summary}
            </p>
          ) : null}

          <Field id="coa-lab" label="Laboratory" error={errors.labId?.message}>
            {editing ? (
              <p id="coa-lab" className="text-sm">
                {report?.labId ? COA_LABS[report.labId].name : "Another company's report"}
              </p>
            ) : (
              <Controller
                control={control}
                name="labId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="coa-lab"
                      className="w-full"
                      aria-invalid={errors.labId ? true : undefined}
                    >
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(COA_LABS).map((lab) => (
                        <SelectItem key={lab.id} value={lab.id}>
                          {lab.name}
                        </SelectItem>
                      ))}
                      <SelectItem value={OTHER_LAB}>
                        Another company&apos;s report (no lab verification)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </Field>

          {isOther ? null : (
            <Field
              id="coa-code"
              label="Report code"
              hint={editing ? "The code never changes. Add a new report instead." : undefined}
              error={errors.reportCode?.message}
            >
              <Input
                id="coa-code"
                autoComplete="off"
                spellCheck={false}
                className={cn(
                  "font-mono",
                  editing &&
                    "bg-ink-50 text-ink-700 focus-visible:border-input cursor-default focus-visible:ring-0",
                )}
                placeholder={codeExample ? `For example ${codeExample}` : undefined}
                readOnly={editing}
                aria-invalid={errors.reportCode ? true : undefined}
                {...register("reportCode")}
              />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="coa-lot"
              label={`Lot${isOther ? " (optional)" : ""}`}
              error={errors.lot?.message}
            >
              <Input
                id="coa-lot"
                autoComplete="off"
                aria-invalid={errors.lot ? true : undefined}
                {...register("lot")}
              />
            </Field>
            <Field
              id="coa-purity"
              label={`Purity${isOther ? " (optional)" : ""}`}
              error={errors.purity?.message}
            >
              <Input
                id="coa-purity"
                autoComplete="off"
                placeholder="As the lab states it, e.g. 99.88%"
                aria-invalid={errors.purity ? true : undefined}
                {...register("purity")}
              />
            </Field>
          </div>

          <Controller
            control={control}
            name="file"
            render={({ field }) => (
              <CoaFileField
                value={field.value || undefined}
                onChange={(url) => field.onChange(url ?? "")}
                uploadEnabled={uploadEnabled}
                linkOnly={linkOnly}
                error={errors.file?.message}
              />
            )}
          />

          {report?.role === "previous" ? (
            <Field
              id="coa-label"
              label="Button label (optional)"
              error={errors.previousLabel?.message}
            >
              <Input
                id="coa-label"
                maxLength={MAX_PREVIOUS_LABEL_LENGTH}
                placeholder="Previous certificate"
                aria-invalid={errors.previousLabel ? true : undefined}
                {...register("previousLabel")}
              />
            </Field>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              <PendingLabel
                pending={isSubmitting}
                idle={editing ? "Save changes" : "Add report"}
                busy="Saving…"
              />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
