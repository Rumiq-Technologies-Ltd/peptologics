"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { AlertCircleIcon } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/features/admin/components/Field";
import { FormSection } from "@/features/admin/components/FormSection";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { RowActionsButton, RowActionsMenu } from "@/features/admin/components/RowActionsMenu";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { StickySaveBar } from "@/features/admin/components/StickySaveBar";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import type { DiscountActionResult } from "@/features/admin/discounts/actions/actionResult";
import {
  createDiscountAction,
  updateDiscountAction,
} from "@/features/admin/discounts/actions/discountActions";
import type { AdminDiscount } from "@/features/admin/discounts/types";
import {
  emptyDiscountValues,
  toActionInput,
  toFormValues,
  type CatalogChoice,
} from "@/features/admin/discounts/utils/discountForm";
import {
  describeAnnouncementInput,
  describeDatesInput,
  describeDiscountSummary,
  describeLimitsInput,
  describeMinimumInput,
} from "@/features/admin/discounts/utils/discountSummary";
import { LocalTime } from "@/features/admin/orders/components/LocalTime";
import { notify } from "@/features/admin/utils/notify";
import {
  MAX_ANNOUNCEMENT_LENGTH,
  MAX_LABEL_LENGTH,
  discountInputSchema,
  type DiscountInput,
} from "@/features/discounts/validation/discount.schema";
import { formatCurrencyExact } from "@/utils/formatCurrency";

import { CollapsibleSection } from "@/features/admin/components/CollapsibleSection";
import { ProductTargetsField } from "./ProductTargetsField";
import { RadioCards } from "./RadioCards";
import { TurnOffDiscountDialog } from "./TurnOffDiscountDialog";
import { WordingReminder } from "./WordingReminder";
import { useDiscountTurnedOff } from "./useDiscountTurnedOff";

interface DiscountFormProps {
  /** Absent when creating a discount. */
  discount?: AdminDiscount;
  catalog: CatalogChoice[];
  /** Chosen products that no active product matches any more (D48). */
  warnings?: string[];
  /** The time a new discount starts by default: the server's now, so the first paint matches. */
  nowIso: string;
  /** Shown once as a toast on arrival, e.g. "Discount created." after the redirect. */
  initialNotice?: string;
}

const SUMMARY_ID = "discount-form-summary";
const FORM_ID = "discount-form";

/** Empty box means "not set"; anything else is a number the schema then checks. */
const optionalNumber = (raw: unknown): number | undefined =>
  raw === "" || raw === null || raw === undefined ? undefined : Number(raw);

/**
 * Creates or edits a discount (D48). Method, value and what it applies to are always open; the
 * optional parts (minimum, limits, dates, announcement) are collapsible and open by themselves
 * when they hold a value. A live summary and, when editing, the usage report sit beside the form.
 * Validates with the same schema the server action re-checks, keeps the saved version it was
 * opened with, and shows "changed since you opened it" when someone else saved first. Start and
 * end are typed in the staff member's own time and sent as exact instants.
 */
export function DiscountForm({
  discount,
  catalog,
  warnings = [],
  nowIso,
  initialNotice,
}: DiscountFormProps) {
  const router = useRouter();
  const now = new Date(nowIso);
  const [current, setCurrent] = useState<AdminDiscount | undefined>(discount);
  const [failure, setFailure] = useState<Extract<DiscountActionResult, { success: false }> | null>(
    null,
  );
  const [baseline, setBaseline] = useState<DiscountInput>(() =>
    discount ? toFormValues(discount) : emptyDiscountValues(now),
  );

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
    defaultValues: baseline,
  });

  const values = useWatch({ control }) as DiscountInput;
  const changed = useUnsavedChangesGuard(baseline, values);
  const [method, kind, valueType, minimum] = [
    values.method,
    values.kind,
    values.valueType,
    values.minimum,
  ];

  useEffect(() => {
    if (!initialNotice) return;
    notify.success(initialNotice);
    window.history.replaceState(null, "", window.location.pathname);
  }, [initialNotice]);

  const turnOff = useDiscountTurnedOff((saved) => setCurrent(saved));

  async function onSubmit(input: DiscountInput): Promise<void> {
    setFailure(null);
    const sent = toActionInput(input);
    const outcome = current
      ? await updateDiscountAction(current.id, current.version, sent)
      : await createDiscountAction(sent);

    if (outcome.success) {
      if (!current && outcome.discount) {
        router.push(`/admin/discounts/${outcome.discount.id}?saved=1`);
        return;
      }
      if (outcome.discount) {
        const next = toFormValues(outcome.discount);
        setCurrent(outcome.discount);
        setBaseline(next);
        reset(next);
      }
      notify.success(outcome.message);
      return;
    }

    setFailure(outcome);
    for (const [field, messages] of Object.entries(outcome.fieldErrors ?? {})) {
      setError(field as keyof DiscountInput, { type: "server", message: messages[0] });
    }
    notify.error(outcome.message);
    document.getElementById(SUMMARY_ID)?.focus();
  }

  const isNew = !current;
  const startsInFuture = Boolean(discount && new Date(discount.startsAt) > now);

  return (
    <form id={FORM_ID} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <PageHeader
        title={current ? current.label : "Create discount"}
        back={{ label: "Back to discounts", href: "/admin/discounts" }}
        titleSuffix={current ? <StatusBadge domain="discount" status={current.status} /> : null}
        actions={
          current ? (
            <RowActionsMenu label={`More actions for ${current.label}`}>
              <RowActionsButton
                disabled={turnOff.pending || isSubmitting}
                onSelect={() => turnOff.request(current)}
              >
                {current.turnedOff ? "Turn back on" : "Turn off…"}
              </RowActionsButton>
            </RowActionsMenu>
          ) : null
        }
      />

      <div id={SUMMARY_ID} tabIndex={-1} aria-live="polite" className="outline-none">
        {failure ? (
          <Alert tone="danger" role="alert" className="p-4">
            <AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div>
              <p>{failure.message}</p>
              {failure.code === "VERSION_CONFLICT" ? (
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
          </Alert>
        ) : null}
      </div>

      {warnings.length > 0 ? (
        <Alert tone="warning" role="alert" className="p-4">
          <div>
            {warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-6">
          <FormSection title="Method">
            <div className="flex justify-end">
              <WordingReminder />
            </div>
            <Controller
              control={control}
              name="method"
              render={({ field }) => (
                <RadioCards
                  label="Method"
                  idPrefix="method"
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    {
                      value: "code",
                      title: "Discount code",
                      description: "Customers type it on the inquiry.",
                    },
                    {
                      value: "automatic",
                      title: "Automatic discount",
                      description: "Applies by itself when the rules match.",
                    },
                  ]}
                />
              )}
            />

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
          </FormSection>

          <FormSection title="Value">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="discount-value-type"
                label="Type of value"
                error={errors.valueType?.message}
              >
                <Controller
                  control={control}
                  name="valueType"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="discount-value-type" onBlur={field.onBlur}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percent">Percentage</SelectItem>
                        <SelectItem value="fixed">Fixed amount</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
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
          </FormSection>

          <FormSection title="Applies to">
            <Controller
              control={control}
              name="kind"
              render={({ field }) => (
                <RadioCards
                  label="Applies to"
                  idPrefix="kind"
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    {
                      value: "order",
                      title: "Amount off the whole order",
                      description: "Taken off the order total.",
                    },
                    {
                      value: "products",
                      title: "Amount off chosen products",
                      description: "Only on the products you pick.",
                    },
                  ]}
                />
              )}
            />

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
                  <p role="alert" className="text-danger mt-1 text-sm">
                    {errors.targets.message}
                  </p>
                ) : null}
              </div>
            ) : null}
          </FormSection>

          <CollapsibleSection
            title="Minimum requirement"
            summary={describeMinimumInput(values)}
            defaultOpen={minimum !== "none"}
            hasError={Boolean(errors.minSpend || errors.minItems || errors.minimum)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="discount-minimum" label="Minimum">
                <Controller
                  control={control}
                  name="minimum"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="discount-minimum" onBlur={field.onBlur}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No minimum</SelectItem>
                        <SelectItem value="spend">Minimum spend</SelectItem>
                        <SelectItem value="items">Minimum number of items</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              {minimum === "spend" ? (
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
              ) : minimum === "items" ? (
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
              ) : null}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Usage limits"
            summary={describeLimitsInput(values)}
            defaultOpen={Boolean(values.maxUses) || values.oncePerCustomer}
            hasError={Boolean(errors.maxUses)}
          >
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
            <Controller
              control={control}
              name="oncePerCustomer"
              render={({ field }) => (
                <div className="flex items-center gap-2">
                  <Switch
                    id="discount-once"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                  <Label htmlFor="discount-once">Limit to one use per customer</Label>
                </div>
              )}
            />
            <p className="admin-hint">
              A customer is an email address (case and any +tag are ignored). It is stored only as a
              hash, never as the address.
            </p>
          </CollapsibleSection>

          <CollapsibleSection
            title="Active dates"
            summary={describeDatesInput(values, now)}
            defaultOpen={Boolean(values.endsAt) || startsInFuture}
            hasError={Boolean(errors.startsAt || errors.endsAt)}
          >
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
          </CollapsibleSection>

          <CollapsibleSection
            title="Top strip announcement (optional)"
            summary={describeAnnouncementInput(values)}
            defaultOpen={Boolean(values.announcement?.trim())}
            hasError={Boolean(errors.announcement)}
          >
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
          </CollapsibleSection>
        </div>

        <aside className="min-w-0 space-y-6 lg:sticky lg:top-20" aria-label="Summary and usage">
          <section
            aria-labelledby="discount-summary-title"
            className="border-ink-200 rounded-xl border bg-white p-5"
          >
            <h2 id="discount-summary-title" className="admin-card-title">
              Summary
            </h2>
            <p className="text-ink-700 mt-2 text-sm">{describeDiscountSummary(values, now)}</p>
          </section>

          {current ? (
            <section
              aria-labelledby="discount-report-title"
              className="border-ink-200 rounded-xl border bg-white p-5"
            >
              <h2 id="discount-report-title" className="admin-card-title">
                Report
              </h2>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-ink-600">Times used</dt>
                  <dd className="admin-data text-lg font-semibold">
                    {current.useCount}
                    {current.maxUses !== null ? ` of ${current.maxUses}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-600">Total discount given</dt>
                  <dd className="admin-data text-lg font-semibold">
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
                    <Link
                      href="/admin/orders"
                      className="text-brand-600 font-medium hover:underline"
                    >
                      Open the orders list
                    </Link>
                    <p className="text-ink-600 text-xs">
                      Each order shows the discount it received.
                    </p>
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}
        </aside>
      </div>

      <StickySaveBar
        dirty={isNew || changed}
        saving={isSubmitting}
        formId={FORM_ID}
        saveLabel={isNew ? "Create discount" : "Save changes"}
        onDiscard={() => reset(baseline)}
      />

      <TurnOffDiscountDialog
        discount={turnOff.confirming}
        busy={turnOff.pending}
        onCancel={turnOff.cancel}
        onConfirm={turnOff.confirm}
      />
    </form>
  );
}
