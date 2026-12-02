"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DiscountActionResult } from "@/features/admin/discounts/actions/actionResult";
import {
  createDiscountAction,
  setDiscountTurnedOffAction,
  updateDiscountAction,
} from "@/features/admin/discounts/actions/discountActions";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import { STATUS_BADGE, STATUS_LABELS } from "@/features/admin/discounts/utils/discountDisplay";
import {
  emptyDiscountValues,
  toActionInput,
  toFormValues,
  type CatalogChoice,
} from "@/features/admin/discounts/utils/discountForm";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import {
  MAX_ANNOUNCEMENT_LENGTH,
  MAX_LABEL_LENGTH,
  discountInputSchema,
  type DiscountInput,
} from "@/features/discounts/validation/discount.schema";
import { formatCurrencyExact } from "@/utils/formatCurrency";
import { cn } from "@/utils/cn";

import { TurnOffDiscountDialog } from "./TurnOffDiscountDialog";
import { ProductTargetsField } from "./ProductTargetsField";
import { WordingReminder } from "./WordingReminder";

interface DiscountFormProps {
  /** Absent when creating a discount. */
  discount?: AdminDiscount;
  catalog: CatalogChoice[];
  /** Chosen products that no active product matches any more (D48). */
  warnings?: string[];
  /** The time a new discount starts by default: the server's now, so the first paint matches. */
  nowIso: string;
}

const SUMMARY_ID = "discount-form-summary";

const SELECT_CLASS =
  "border-input bg-background h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring outline-none";

/** Empty box means "not set"; anything else is a number the schema then checks. */
const optionalNumber = (raw: unknown): number | undefined =>
  raw === "" || raw === null || raw === undefined ? undefined : Number(raw);

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-600 text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-ink-200 space-y-4 rounded-lg border bg-white p-5">
      <h2 className="text-ink-950 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Creates or edits a discount, in Shopify-style sections: method, value, applies to, minimum,
 * limits, dates, announcement (D48). Validates with the same schema the server action re-checks,
 * keeps the saved version it was opened with, and shows "changed since you opened it" when
 * someone else saved first. Start and end are typed in the staff member's own time and sent as
 * exact instants.
 */
export function DiscountForm({ discount, catalog, warnings = [], nowIso }: DiscountFormProps) {
  const router = useRouter();
  const [current, setCurrent] = useState<AdminDiscount | undefined>(discount);
  const [result, setResult] = useState<DiscountActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DiscountInput>({
    resolver: standardSchemaResolver(discountInputSchema),
    mode: "onBlur",
    defaultValues: discount ? toFormValues(discount) : emptyDiscountValues(new Date(nowIso)),
  });

  const [method, kind, valueType, minimum] = useWatch({
    control,
    name: ["method", "kind", "valueType", "minimum"],
  });

  function focusSummary(): void {
    document.getElementById(SUMMARY_ID)?.focus();
  }

  async function onSubmit(values: DiscountInput): Promise<void> {
    setResult(null);
    const input = toActionInput(values);
    const outcome = current
      ? await updateDiscountAction(current.id, current.version, input)
      : await createDiscountAction(input);

    setResult(outcome);

    if (outcome.success) {
      if (!current && outcome.discount) {
        router.push(`/admin/discounts/${outcome.discount.id}?saved=1`);
        return;
      }
      if (outcome.discount) {
        setCurrent(outcome.discount);
        reset(toFormValues(outcome.discount));
      }
      return;
    }

    for (const [field, messages] of Object.entries(outcome.fieldErrors ?? {})) {
      setError(field as keyof DiscountInput, { type: "server", message: messages[0] });
    }
    focusSummary();
  }

  const [confirmingOff, setConfirmingOff] = useState(false);

  /** Turning off asks first; turning back on is one click. */
  function requestToggle(): void {
    if (current?.turnedOff) toggleOff();
    else setConfirmingOff(true);
  }

  function toggleOff(): void {
    if (!current) return;
    startTransition(async () => {
      const outcome = await setDiscountTurnedOffAction(
        current.id,
        current.version,
        !current.turnedOff,
      );
      setResult(outcome);
      setConfirmingOff(false);
      if (outcome.success && outcome.discount) setCurrent(outcome.discount);
    });
  }

  const showsMinimum = minimum !== "none";

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-ink-950 text-2xl font-bold">
            {current ? current.label : "Create discount"}
          </h1>
          {current ? (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                STATUS_BADGE[current.status],
              )}
            >
              {STATUS_LABELS[current.status]}
            </span>
          ) : null}
        </div>
        <Link href="/admin/discounts" className="text-ink-700 text-sm underline underline-offset-4">
          Back to discounts
        </Link>
      </div>

      <div id={SUMMARY_ID} tabIndex={-1} aria-live="polite" className="outline-none">
        {result && !result.success ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
          >
            <AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div>
              <p>{result.message}</p>
              {result.code === "VERSION_CONFLICT" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => window.location.reload()}
                >
                  Reload
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
        {result?.success ? (
          <div className="flex items-start gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>{result.message}</p>
          </div>
        ) : null}
      </div>

      {warnings.length > 0 ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}

      {current ? (
        <Section title="Report">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-ink-600">Times used</dt>
              <dd className="text-lg font-semibold">
                {current.useCount}
                {current.maxUses !== null ? ` of ${current.maxUses}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-ink-600">Total discount given</dt>
              <dd className="text-lg font-semibold">
                {formatCurrencyExact(current.totalDiscountCents)}
              </dd>
            </div>
            <div>
              <dt className="text-ink-600">Last used</dt>
              <dd>{current.lastUsedAt ? <LocalTime value={current.lastUsedAt} /> : "Never"}</dd>
            </div>
            <div>
              <dt className="text-ink-600">Orders</dt>
              <dd>
                <Link href="/admin/orders" className="underline underline-offset-4">
                  Open the orders list
                </Link>
                <p className="text-ink-600 text-xs">Each order shows the discount it received.</p>
              </dd>
            </div>
          </dl>
        </Section>
      ) : null}

      <WordingReminder />

      <Section title="Method">
        <div role="radiogroup" aria-label="Method" className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" value="code" {...register("method")} />
            Discount code
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" value="automatic" {...register("method")} />
            Automatic discount
          </label>
        </div>

        {method === "code" ? (
          <Field
            id="discount-code"
            label="Code"
            error={errors.code?.message}
            hint="Letters and numbers. Case and spaces do not matter to customers. A promoted spelling such as MO.BIOHACK is kept for display."
          >
            <Input
              id="discount-code"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby="discount-code-hint"
              className="font-mono"
              {...register("code")}
            />
          </Field>
        ) : null}

        <Field
          id="discount-label"
          label="Name customers see"
          error={errors.label?.message}
          hint={`Shown in the cart and in both emails. Up to ${MAX_LABEL_LENGTH} characters, for example "15% off your order".`}
        >
          <Input
            id="discount-label"
            aria-invalid={errors.label ? true : undefined}
            aria-describedby="discount-label-hint"
            {...register("label")}
          />
        </Field>
      </Section>

      <Section title="Value">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="discount-value-type" label="Type of value" error={errors.valueType?.message}>
            <select id="discount-value-type" className={SELECT_CLASS} {...register("valueType")}>
              <option value="percent">Percentage</option>
              <option value="fixed">Fixed amount</option>
            </select>
          </Field>
          <Field
            id="discount-value"
            label={valueType === "percent" ? "Percent off" : "Dollars off"}
            error={errors.value?.message}
            hint={
              kind === "products" && valueType === "fixed"
                ? "Taken off each vial of the chosen products."
                : undefined
            }
          >
            <Input
              id="discount-value"
              type="number"
              inputMode="decimal"
              step={valueType === "percent" ? "1" : "0.01"}
              min="0"
              aria-invalid={errors.value ? true : undefined}
              {...register("value", { valueAsNumber: true })}
            />
          </Field>
        </div>
      </Section>

      <Section title="Applies to">
        <div role="radiogroup" aria-label="Applies to" className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" value="order" {...register("kind")} />
            Amount off the whole order
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" value="products" {...register("kind")} />
            Amount off chosen products
          </label>
        </div>

        {kind === "products" ? (
          <div>
            <Controller
              control={control}
              name="targets"
              render={({ field }) => (
                <ProductTargetsField
                  catalog={catalog}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            {errors.targets?.message ? (
              <p role="alert" className="mt-1 text-sm text-red-700">
                {errors.targets.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </Section>

      <Section title="Minimum requirement">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="discount-minimum" label="Minimum">
            <select id="discount-minimum" className={SELECT_CLASS} {...register("minimum")}>
              <option value="none">No minimum</option>
              <option value="spend">Minimum spend</option>
              <option value="items">Minimum number of items</option>
            </select>
          </Field>
          {showsMinimum ? (
            minimum === "spend" ? (
              <Field
                id="discount-min-spend"
                label="Minimum spend (dollars)"
                error={errors.minSpend?.message}
                hint={kind === "products" ? "Counted on the chosen products only." : undefined}
              >
                <Input
                  id="discount-min-spend"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  {...register("minSpend", { setValueAs: optionalNumber })}
                />
              </Field>
            ) : (
              <Field
                id="discount-min-items"
                label="Minimum items"
                error={errors.minItems?.message}
                hint={kind === "products" ? "Counted on the chosen products only." : undefined}
              >
                <Input
                  id="discount-min-items"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  {...register("minItems", { setValueAs: optionalNumber })}
                />
              </Field>
            )
          ) : null}
        </div>
      </Section>

      <Section title="Maximum uses">
        <Field
          id="discount-max-uses"
          label="Limit the total number of uses (optional)"
          error={errors.maxUses?.message}
        >
          <Input
            id="discount-max-uses"
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            className="max-w-48"
            {...register("maxUses", { setValueAs: optionalNumber })}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register("oncePerCustomer")} />
          Limit to one use per customer
        </label>
        <p className="text-ink-600 text-xs">
          A customer is an email address (case and any +tag are ignored). It is stored only as a
          hash, never as the address.
        </p>
      </Section>

      <Section title="Active dates">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="discount-starts" label="Start" error={errors.startsAt?.message}>
            <Input
              id="discount-starts"
              type="datetime-local"
              aria-invalid={errors.startsAt ? true : undefined}
              {...register("startsAt")}
            />
          </Field>
          <Field
            id="discount-ends"
            label="End (optional)"
            error={errors.endsAt?.message}
            hint="In your own time zone. Leave empty for no end date."
          >
            <Input
              id="discount-ends"
              type="datetime-local"
              aria-invalid={errors.endsAt ? true : undefined}
              {...register("endsAt")}
            />
          </Field>
        </div>
      </Section>

      <Section title="Top strip announcement (optional)">
        <Field
          id="discount-announcement"
          label="Announcement"
          error={errors.announcement?.message}
          hint={`While this discount is active this replaces the shipping line in the strip on every page, then the shipping line returns by itself when it ends, is turned off or is used up (within about a minute). If two active discounts have an announcement, the one that started most recently shows, then the one with the lower id. Up to ${MAX_ANNOUNCEMENT_LENGTH} characters.`}
        >
          <Input
            id="discount-announcement"
            aria-describedby="discount-announcement-hint"
            {...register("announcement")}
          />
        </Field>
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting || pending}>
          {isSubmitting ? "Saving…" : current ? "Save changes" : "Create discount"}
        </Button>
        {current ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending || isSubmitting}
            onClick={requestToggle}
          >
            {current.turnedOff ? "Turn back on" : "Turn off"}
          </Button>
        ) : null}
      </div>

      <TurnOffDiscountDialog
        discount={confirmingOff ? (current ?? null) : null}
        busy={pending}
        onCancel={() => setConfirmingOff(false)}
        onConfirm={toggleOff}
      />
    </form>
  );
}
