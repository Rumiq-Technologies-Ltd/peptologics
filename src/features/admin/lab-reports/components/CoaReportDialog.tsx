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
import { Label } from "@/components/ui/label";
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

import { CoaFileField } from "./CoaFileField";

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

const SELECT_CLASS =
  "border-input bg-background h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring outline-none";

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
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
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
            <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {summary}
            </p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="coa-lab">Laboratory</Label>
            {editing ? (
              <p id="coa-lab" className="text-sm">
                {report?.labId ? COA_LABS[report.labId].name : "Another company's report"}
              </p>
            ) : (
              <select
                id="coa-lab"
                className={SELECT_CLASS}
                aria-invalid={errors.labId ? true : undefined}
                {...register("labId")}
              >
                <option value="">Choose…</option>
                {Object.values(COA_LABS).map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {lab.name}
                  </option>
                ))}
                <option value={OTHER_LAB}>
                  Another company&apos;s report (no lab verification)
                </option>
              </select>
            )}
            {errors.labId ? <p className="text-sm text-red-700">{errors.labId.message}</p> : null}
          </div>

          {isOther ? null : (
            <div className="space-y-1.5">
              <Label htmlFor="coa-code">Report code</Label>
              <Input
                id="coa-code"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                placeholder={codeExample ? `For example ${codeExample}` : undefined}
                readOnly={editing}
                aria-invalid={errors.reportCode ? true : undefined}
                {...register("reportCode")}
              />
              {errors.reportCode ? (
                <p className="text-sm text-red-700">{errors.reportCode.message}</p>
              ) : null}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="coa-lot">Lot{isOther ? " (optional)" : ""}</Label>
              <Input
                id="coa-lot"
                autoComplete="off"
                aria-invalid={errors.lot ? true : undefined}
                {...register("lot")}
              />
              {errors.lot ? <p className="text-sm text-red-700">{errors.lot.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="coa-purity">Purity{isOther ? " (optional)" : ""}</Label>
              <Input
                id="coa-purity"
                autoComplete="off"
                placeholder="As the lab states it, e.g. 99.88%"
                aria-invalid={errors.purity ? true : undefined}
                {...register("purity")}
              />
              {errors.purity ? (
                <p className="text-sm text-red-700">{errors.purity.message}</p>
              ) : null}
            </div>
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
            <div className="space-y-1.5">
              <Label htmlFor="coa-label">Button label (optional)</Label>
              <Input
                id="coa-label"
                maxLength={MAX_PREVIOUS_LABEL_LENGTH}
                placeholder="Previous certificate"
                aria-invalid={errors.previousLabel ? true : undefined}
                {...register("previousLabel")}
              />
              {errors.previousLabel ? (
                <p className="text-sm text-red-700">{errors.previousLabel.message}</p>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : editing ? "Save changes" : "Add report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
