"use client";

import Image from "next/image";
import { useId, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { LoaderCircleIcon, UploadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  finalizeContentImageUploadAction,
  requestContentImageUploadAction,
} from "@/features/admin/content/actions/contentActions";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  isAllowedImageType,
} from "@/features/admin/products/utils/imageRules";

import { TextField } from "./TextField";

/**
 * The picture inside a section (today: the home standards block). Same upload flow as a product
 * photo: the browser sends the file straight to S3 with a presigned URL, then the server checks and
 * converts it. The checks here only save a round trip; the server repeats them.
 */
export function ContentImageField({ uploadEnabled = true }: { uploadEnabled?: boolean }) {
  const { setValue } = useFormContext();
  const inputId = useId();
  const url = useWatch({ name: "imageUrl" }) as string | undefined;
  const alt = useWatch({ name: "imageAlt" }) as string | undefined;
  const width = useWatch({ name: "imageWidth" }) as number | undefined;
  const height = useWatch({ name: "imageHeight" }) as number | undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File): Promise<void> {
    setError(null);
    if (!isAllowedImageType(file.type)) return setError("Use a JPEG, PNG or WebP picture.");
    if (file.size > MAX_IMAGE_BYTES) return setError("The picture must be 5 MB or smaller.");

    setBusy(true);
    try {
      const ticket = await requestContentImageUploadAction({
        contentType: file.type,
        size: file.size,
      });
      if (!ticket.success) return setError(ticket.message);

      const put = await fetch(ticket.url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) return setError("The upload did not go through. Please try again.");

      const finalized = await finalizeContentImageUploadAction(ticket.key);
      if (!finalized.success) return setError(finalized.message);

      const options = { shouldDirty: true, shouldValidate: true };
      setValue("imageUrl", finalized.imageUrl, options);
      setValue("imageWidth", finalized.width, options);
      setValue("imageHeight", finalized.height, options);
    } catch {
      setError("The upload did not go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-medium">Picture</legend>
      <div className="flex flex-wrap items-start gap-4">
        <div className="bg-image-well relative h-40 w-32 shrink-0 overflow-hidden rounded-md">
          {url && width && height ? (
            <Image
              src={url}
              alt={alt || "Current picture"}
              width={width}
              height={height}
              sizes="128px"
              className="size-full object-contain"
            />
          ) : null}
        </div>

        <div className="text-sm">
          {uploadEnabled ? (
            <>
              <input
                id={inputId}
                type="file"
                accept={ALLOWED_IMAGE_TYPES.join(",")}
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
                  {busy ? "Uploading…" : "Replace picture"}
                </label>
              </Button>
              <p className="text-ink-600 mt-2">
                JPEG, PNG or WebP, up to 5 MB, between 400 and 4000 pixels on each side, not more
                than twice as wide as tall (or the reverse). It is converted to WebP.
              </p>
            </>
          ) : (
            <p className="text-ink-600">Picture upload is not set up in this environment.</p>
          )}
          <p role="alert" className="text-danger mt-2">
            {error}
          </p>
        </div>
      </div>

      <TextField
        path="imageAlt"
        label="Picture description"
        hint="Read aloud by screen readers. Describe what the picture shows."
      />
      <TextField path="imageCaption" label="Caption" />
    </fieldset>
  );
}
