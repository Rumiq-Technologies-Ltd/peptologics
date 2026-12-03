"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch, type DefaultValues } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/features/admin/components/Field";
import { FormSection } from "@/features/admin/components/FormSection";
import { PageHeader } from "@/features/admin/components/PageHeader";
import { StickySaveBar } from "@/features/admin/components/StickySaveBar";
import { useReversibleAction } from "@/features/admin/hooks/useReversibleAction";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import { notify } from "@/features/admin/utils/notify";
import type { ProductActionResult } from "@/features/admin/products/actions/actionResult";
import {
  createProductAction,
  updateProductAction,
} from "@/features/admin/products/actions/productActions";
import type { AdminProduct } from "@/features/admin/products/types";
import { suggestProductSlug } from "@/features/admin/products/utils/productSlug";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/features/admin/products/utils/productList";
import {
  MAX_PRODUCT_DESCRIPTION_LENGTH,
  productInputSchema,
  type ProductInput,
} from "@/features/admin/products/validation/product.schema";
import type { ProductStatus } from "@/features/products/types/product";
import type { AdminRole } from "@/lib/admin/roles";
import { computeCostPerMg } from "@/lib/dynamodb/entities";
import { formatCostPerMg } from "@/utils/formatCurrency";

import { ArchivedBanner, ProductHeaderMenu } from "./ProductFormHeader";
import { ProductImageField } from "./ProductImageField";
import { saveProductStatus } from "./useProductRowActions";

interface ProductFormProps {
  /** Absent when adding a product. */
  product?: AdminProduct;
  /** The display order a new product starts with: after the last one. */
  defaultSortOrder: number;
  uploadEnabled: boolean;
  /** Shown once as a toast on arrival, e.g. after adding a product moved the browser here. */
  initialNotice?: string;
  role?: AdminRole;
}

/** Focused after a failed save so a keyboard or screen-reader user lands on the message. */
const SUMMARY_ID = "product-form-summary";
const FORM_ID = "product-form";

/** Vial size and price start empty on a new product, so typing "10" gives 10, not "010". */
function toValues(
  product: AdminProduct | undefined,
  defaultSortOrder: number,
): DefaultValues<ProductInput> {
  if (!product) {
    return {
      name: "",
      slug: "",
      description: "",
      category: "peptide",
      strengthUnit: "mg",
      status: "active",
      featured: false,
      sortOrder: defaultSortOrder,
      imageUrl: undefined,
    };
  }

  return {
    name: product.name,
    slug: product.slug,
    description: product.description ?? "",
    category: product.category,
    strength: product.strength,
    strengthUnit: product.strengthUnit,
    price: product.priceCents / 100,
    status: product.status,
    featured: product.featured,
    sortOrder: product.sortOrder,
    imageUrl: product.imageUrl ?? undefined,
  };
}

/**
 * Adds or edits a product. Validates with the same schema the server action re-checks, keeps the
 * saved version it was opened with, and shows the "changed since you opened it" message when
 * someone else saved first. Two columns from `lg`; a Save bar appears once something changed.
 */
export function ProductForm({
  product,
  defaultSortOrder,
  uploadEnabled,
  initialNotice,
  role = "editor",
}: ProductFormProps) {
  const router = useRouter();
  const [current, setCurrent] = useState<AdminProduct | undefined>(product);
  const [baseline, setBaseline] = useState(() => toValues(product, defaultSortOrder));
  const [failure, setFailure] = useState<Extract<ProductActionResult, { success: false }> | null>(
    null,
  );
  const [slugEdited, setSlugEdited] = useState(Boolean(product));
  // The saved copy as of the latest answer, for an Undo that runs after the screen re-rendered.
  const savedRef = useRef(product);
  useEffect(() => {
    savedRef.current = current;
  }, [current]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: standardSchemaResolver(productInputSchema),
    mode: "onBlur",
    defaultValues: baseline,
  });

  const values = useWatch({ control });
  const changed = useUnsavedChangesGuard(baseline, values);
  const [name, strength, unit, price, slug, category] = useWatch({
    control,
    name: ["name", "strength", "strengthUnit", "price", "slug", "category"],
  });

  // The toast for "Product added." after the redirect; the address is then cleaned.
  useEffect(() => {
    if (!initialNotice) return;
    notify.success(initialNotice);
    window.history.replaceState(null, "", window.location.pathname);
  }, [initialNotice]);

  const hasSizeAndPrice = strength > 0 && price >= 0;
  const showsCost = unit === "mg" && category !== "blend" && hasSizeAndPrice;
  const costLabel = showsCost
    ? formatCostPerMg(computeCostPerMg(Math.round(price * 100), strength))
    : hasSizeAndPrice
      ? "Not applicable"
      : "shown once you enter a size and price";

  function suggestSlug(): void {
    setValue(
      "slug",
      suggestProductSlug(getValues("name"), getValues("strength"), getValues("strengthUnit")),
      { shouldDirty: true, shouldValidate: true },
    );
  }

  function maybeSuggestSlug(): void {
    // Until staff edit the web address themselves it follows the name and size.
    if (!slugEdited) suggestSlug();
  }

  function adopt(saved: AdminProduct): void {
    const next = toValues(saved, defaultSortOrder);
    setCurrent(saved);
    setBaseline(next);
    reset(next);
  }

  async function onSubmit(input: ProductInput): Promise<void> {
    setFailure(null);
    const outcome = current
      ? await updateProductAction(current.id, current.version, input)
      : await createProductAction(input);

    if (outcome.success) {
      if (!current && outcome.product) {
        // Go to the product's own page, so a reload shows the product and not an empty form.
        router.push(`/admin/products/${outcome.product.id}?saved=1`);
        return;
      }
      if (outcome.product) {
        adopt(outcome.product);
        setSlugEdited(true);
      }
      notify.success(
        outcome.message.startsWith("Nothing to save") ? outcome.message : "Product saved.",
      );
      return;
    }

    setFailure(outcome);
    for (const [field, messages] of Object.entries(outcome.fieldErrors ?? {})) {
      setError(field as keyof ProductInput, { type: "server", message: messages[0] });
    }
    document.getElementById(SUMMARY_ID)?.focus();
  }

  const statusChange = useReversibleAction<ProductStatus>({
    run: async (next) => {
      const saved = savedRef.current;
      if (!saved) return { success: false };
      const result = await saveProductStatus(saved.id, saved.version, next);
      if (!result.success) return { success: false, message: result.message };
      if (result.product) {
        savedRef.current = result.product;
        setCurrent(result.product);
        setBaseline((b) => ({ ...b, status: result.product?.status }));
      }
      router.refresh();
      return { success: true };
    },
    // The Status field follows, without counting as an unsaved edit.
    apply: (next) => {
      setCurrent((c) => (c ? { ...c, status: next } : c));
      setValue("status", next, { shouldDirty: false });
    },
    successMessage: (next) =>
      next === "archived"
        ? `Archived ${current?.name ?? "product"}.`
        : `Restored ${current?.name ?? "product"}.`,
  });

  const slugChanging = Boolean(current && slug !== current.slug);
  const isNew = !current;

  return (
    <form id={FORM_ID} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <PageHeader
        title={current ? current.name : "Add product"}
        back={{ label: "Back to products", href: "/admin/products" }}
        actions={
          current ? (
            <ProductHeaderMenu
              product={current}
              role={role}
              busy={statusChange.pending}
              onArchive={() => void statusChange.execute("archived", current.status)}
              onRestore={() => void statusChange.execute("active", current.status)}
            />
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

      {current?.status === "archived" ? (
        <ArchivedBanner
          busy={statusChange.pending}
          onRestore={() => void statusChange.execute("active", current.status)}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <FormSection title="Basic information">
            <Field id="name" label="Name" error={errors.name?.message}>
              <Input
                id="name"
                aria-invalid={Boolean(errors.name)}
                {...register("name", { onBlur: maybeSuggestSlug })}
              />
            </Field>
            <Field
              id="description"
              label="Description"
              error={errors.description?.message}
              hint={`Optional. Up to ${MAX_PRODUCT_DESCRIPTION_LENGTH} characters.`}
            >
              <Textarea
                id="description"
                rows={4}
                aria-describedby="description-hint"
                {...register("description")}
              />
            </Field>
            <Field id="category" label="Category" error={errors.category?.message}>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="category" aria-label="Category" onBlur={field.onBlur}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </FormSection>

          <FormSection title="Pricing & specification">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="strength" label="Vial size" error={errors.strength?.message}>
                <Input
                  id="strength"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  aria-invalid={Boolean(errors.strength)}
                  {...register("strength", { valueAsNumber: true, onBlur: maybeSuggestSlug })}
                />
              </Field>
              <Field id="strengthUnit" label="Unit" error={errors.strengthUnit?.message}>
                <Controller
                  control={control}
                  name="strengthUnit"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(next) => {
                        field.onChange(next);
                        maybeSuggestSlug();
                      }}
                    >
                      <SelectTrigger id="strengthUnit" aria-label="Unit" onBlur={field.onBlur}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mg">mg</SelectItem>
                        <SelectItem value="ml">ml</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>
            <Field
              id="price"
              label="Price (USD)"
              error={errors.price?.message}
              hint={`Cost per mg: ${costLabel}. Worked out from the price and vial size.`}
            >
              <Input
                id="price"
                type="number"
                inputMode="decimal"
                step="0.01"
                aria-invalid={Boolean(errors.price)}
                aria-describedby="price-hint"
                {...register("price", { valueAsNumber: true })}
              />
            </Field>
          </FormSection>

          <FormSection title="Photo">
            <Controller
              control={control}
              name="imageUrl"
              render={({ field }) => (
                <ProductImageField
                  value={field.value}
                  onChange={(url) => field.onChange(url)}
                  productName={name}
                  uploadEnabled={uploadEnabled}
                />
              )}
            />
            {errors.imageUrl?.message ? (
              <p role="alert" className="text-danger text-sm">
                {errors.imageUrl.message}
              </p>
            ) : null}
          </FormSection>
        </div>

        <div className="space-y-6">
          <FormSection title="Publishing">
            <Field id="status" label="Status" error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="status" aria-label="Status" onBlur={field.onBlur}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <div className="flex items-start gap-3">
              <Controller
                control={control}
                name="featured"
                render={({ field }) => (
                  <Switch
                    id="featured"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-describedby="featured-hint"
                  />
                )}
              />
              <div className="space-y-1">
                <Label htmlFor="featured">Featured</Label>
                <p id="featured-hint" className="admin-hint">
                  Shows on the home page when among the first three featured active products.
                </p>
              </div>
            </div>
          </FormSection>

          <FormSection title="Web address">
            <Field
              id="slug"
              label="Web address"
              error={errors.slug?.message}
              hint={`Shown as /products/${slug || "…"}. Made from the name and vial size; edit it only if you need to.`}
            >
              <div className="flex gap-2">
                <Input
                  id="slug"
                  className="font-mono"
                  aria-invalid={Boolean(errors.slug)}
                  aria-describedby="slug-hint"
                  {...register("slug", { onChange: () => setSlugEdited(true) })}
                />
                <Button type="button" variant="outline" onClick={suggestSlug}>
                  Suggest
                </Button>
              </div>
            </Field>
            {slugChanging ? (
              <p className="text-sm text-amber-900">
                Changing the web address keeps the old link working: it will redirect here. The new
                page takes a few minutes to go live.
              </p>
            ) : null}
            <p className="admin-hint">
              A few older addresses are redirected by the site itself before products are checked,
              so do not reuse the address of a product that was renamed earlier.
            </p>
          </FormSection>

          <details className="border-ink-200 rounded-xl border bg-white">
            <summary className="admin-card-title focus-visible:ring-ring cursor-pointer rounded-xl p-5 outline-none focus-visible:ring-[3px] sm:p-6">
              Advanced
            </summary>
            <div className="px-5 pb-5 sm:px-6 sm:pb-6">
              <Field
                id="sortOrder"
                label="Display order"
                error={errors.sortOrder?.message}
                hint="Lower numbers come first. Usually set by dragging in the product list."
              >
                <Input
                  id="sortOrder"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  aria-invalid={Boolean(errors.sortOrder)}
                  aria-describedby="sortOrder-hint"
                  {...register("sortOrder", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </details>
        </div>
      </div>

      <StickySaveBar
        dirty={isNew || changed}
        saving={isSubmitting}
        formId={FORM_ID}
        saveLabel={isNew ? "Add product" : "Save changes"}
        onDiscard={() => reset(baseline)}
      />
    </form>
  );
}
