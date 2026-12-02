"use client";

import { useId, useState } from "react";
import { ExternalLinkIcon, LoaderCircleIcon, UploadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  finalizeFileUploadAction,
  requestFileUploadAction,
} from "@/features/admin/lab-reports/actions/coaActions";
import {
  COA_UPLOAD_TYPES,
  isCoaUploadType,
  maxBytesFor,
} from "@/features/admin/lab-reports/utils/coaRules";

interface CoaFileFieldProps {
  value: string | undefined;
  onChange: (url: string | undefined) => void;
  /** False when no media bucket is configured: upload is hidden and the current file is shown. */
  uploadEnabled: boolean;
  /** PL3, PL2 and Elora reports are link-only (D22, D25): no file at all. */
  linkOnly: boolean;
  error?: string;
}

/**
 * Picks a PDF or image, sends it straight to S3 with a presigned URL, then asks the server to
 * check it (and convert an image). The checks here (type, size) only save a round trip: the
 * server repeats them and checks the file's own bytes.
 */
export function CoaFileField({
  value,
  onChange,
  uploadEnabled,
  linkOnly,
  error,
}: CoaFileFieldProps) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (linkOnly) {
    return (
      <div>
        <p className="text-sm font-medium">File</p>
        <p className="text-ink-600 mt-1 text-sm">
          PL3, PL2 and Elora reports are link-only: customers are sent to the lab&apos;s own record,
          so no file is added.
        </p>
      </div>
    );
  }

  async function upload(file: File): Promise<void> {
    setProblem(null);

    if (!isCoaUploadType(file.type)) return setProblem("Use a PDF, or a JPEG, PNG or WebP image.");
    if (file.size > maxBytesFor(file.type)) {
      return setProblem(
        file.type === "application/pdf"
          ? "A PDF must be 10 MB or smaller."
          : "An image must be 20 MB or smaller.",
      );
    }

    setBusy(true);
    try {
      const ticket = await requestFileUploadAction({ contentType: file.type, size: file.size });
      if (!ticket.success) return setProblem(ticket.message);

      const put = await fetch(ticket.url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) return setProblem("The upload did not go through. Please try again.");

      const finalized = await finalizeFileUploadAction(ticket.key);
      if (!finalized.success) return setProblem(finalized.message);

      onChange(finalized.fileUrl);
    } catch {
      setProblem("The upload did not go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const shown = problem ?? error;

  return (
    <div>
      <p className="text-sm font-medium">File (optional)</p>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
        {value ? (
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary inline-flex items-center gap-1 underline underline-offset-4"
          >
            <ExternalLinkIcon className="size-4" aria-hidden="true" />
            {value.toLowerCase().endsWith(".pdf") ? "Open PDF" : "Open image"}{" "}
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <span className="text-ink-600">
            No file: customers are sent to the lab&apos;s record.
          </span>
        )}

        {uploadEnabled ? (
          <>
            <input
              id={inputId}
              type="file"
              accept={COA_UPLOAD_TYPES.join(",")}
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(file);
              }}
            />
            <Button asChild variant="outline" size="sm" aria-disabled={busy}>
              <label htmlFor={inputId} className="cursor-pointer">
                {busy ? (
                  <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
                ) : (
                  <UploadIcon aria-hidden="true" />
                )}
                {busy ? "Uploading…" : value ? "Replace file" : "Upload file"}
              </label>
            </Button>
            {value ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)}>
                Remove
              </Button>
            ) : null}
          </>
        ) : (
          <span className="text-ink-600">File upload is not set up in this environment.</span>
        )}
      </div>
      {uploadEnabled ? (
        <p className="text-ink-600 mt-2 text-sm">
          A PDF up to 10 MB (kept as it is), or a JPEG, PNG or WebP image up to 20 MB (converted to
          WebP).
        </p>
      ) : null}
      <p role="alert" className="mt-1 text-sm text-red-700">
        {shown}
      </p>
    </div>
  );
}
