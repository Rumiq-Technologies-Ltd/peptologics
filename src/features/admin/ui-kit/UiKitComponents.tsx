"use client";

import { PackageIcon } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/features/admin/components/ConfirmDialog";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowActions,
  DataTableRowLink,
  DataTableSkeleton,
} from "@/features/admin/components/DataTable";
import { EmptyState } from "@/features/admin/components/EmptyState";
import { Field } from "@/features/admin/components/Field";
import { FilterBar } from "@/features/admin/components/FilterBar";
import { FormSection } from "@/features/admin/components/FormSection";
import { MetricCard } from "@/features/admin/components/MetricCard";
import {
  RowActionsButton,
  RowActionsLink,
  RowActionsMenu,
  RowActionsSeparator,
} from "@/features/admin/components/RowActionsMenu";
import { SearchInput } from "@/features/admin/components/SearchInput";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import { StatusTabs } from "@/features/admin/components/StatusTabs";
import { StickySaveBar } from "@/features/admin/components/StickySaveBar";
import { STATUS_DISPLAY } from "@/features/admin/constants/statusTone";
import { useReversibleAction } from "@/features/admin/hooks/useReversibleAction";
import { useUnsavedChangesGuard } from "@/features/admin/hooks/useUnsavedChangesGuard";
import { notify } from "@/features/admin/utils/notify";
import { PendingLabel } from "@/features/admin/components/PendingLabel";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <h2 className="admin-section-title">{title}</h2>
      {children}
    </section>
  );
}

const ROWS = [
  { id: "1", name: "Sample peptide A", price: "$49.00" },
  { id: "2", name: "Sample peptide B", price: "$89.00" },
];

function StatusBadges() {
  return (
    <Card>
      <CardContent className="space-y-4">
        {(Object.keys(STATUS_DISPLAY) as (keyof typeof STATUS_DISPLAY)[]).map((domain) => (
          <div key={domain} className="flex flex-wrap items-center gap-2">
            <span className="admin-hint w-20">{domain}</span>
            {Object.keys(STATUS_DISPLAY[domain]).map((status) => (
              // The domain and status are paired by construction, so the union is safe to widen here.
              <StatusBadge
                key={status}
                {...({ domain, status } as ComponentProps<typeof StatusBadge>)}
              />
            ))}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Tables() {
  const [state, setState] = useState<"data" | "empty" | "loading">("data");
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {(["data", "empty", "loading"] as const).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={state === value ? "default" : "outline"}
            onClick={() => setState(value)}
          >
            {value}
          </Button>
        ))}
      </div>
      <DataTable>
        <DataTableHeader>
          <DataTableHeadCell>Name</DataTableHeadCell>
          <DataTableHeadCell>Status</DataTableHeadCell>
          <DataTableHeadCell align="right">Price</DataTableHeadCell>
          <DataTableHeadCell className="w-12">
            <span className="sr-only">Actions</span>
          </DataTableHeadCell>
        </DataTableHeader>
        <DataTableBody>
          {state === "loading" ? <DataTableSkeleton columns={4} /> : null}
          {state === "empty" ? (
            <DataTableEmpty
              columns={4}
              icon={PackageIcon}
              title="No products yet"
              description="This is normal for a new site."
              action={<Button size="sm">Add product</Button>}
            />
          ) : null}
          {state === "data"
            ? ROWS.map((row) => (
                <DataTableRow key={row.id}>
                  <DataTableCell>
                    <DataTableRowLink href={`#row-${row.id}`}>{row.name}</DataTableRowLink>
                  </DataTableCell>
                  <DataTableCell label="Status">
                    <StatusBadge domain="product" status="active" />
                  </DataTableCell>
                  <DataTableCell label="Price" align="right" mono>
                    {row.price}
                  </DataTableCell>
                  <DataTableRowActions>
                    <RowActionsMenu label={`Actions for ${row.name}`}>
                      <RowActionsLink href={`#edit-${row.id}`}>Edit</RowActionsLink>
                      <RowActionsLink href="/" external>
                        View on site
                      </RowActionsLink>
                      <RowActionsSeparator />
                      <RowActionsButton danger onSelect={() => notify.info("Example only")}>
                        Archive
                      </RowActionsButton>
                    </RowActionsMenu>
                  </DataTableRowActions>
                </DataTableRow>
              ))
            : null}
        </DataTableBody>
      </DataTable>
    </div>
  );
}

function FormDemo() {
  const initial = { name: "Sample" };
  const [values, setValues] = useState(initial);
  const dirty = useUnsavedChangesGuard(initial, values);
  return (
    <form
      id="kit-form"
      onSubmit={(event) => {
        event.preventDefault();
        notify.success("Saved (example only).");
      }}
    >
      <FormSection title="Form section" description="Change the field to see the save bar.">
        <Field id="kit-name" label="Name" hint="Shown in lists.">
          <Input
            id="kit-name"
            value={values.name}
            onChange={(event) => setValues({ name: event.target.value })}
          />
        </Field>
        <Field id="kit-name-error" label="Field with an error" error="Enter a valid value.">
          <Input id="kit-name-error" aria-invalid="true" defaultValue="bad" />
        </Field>
      </FormSection>
      <StickySaveBar dirty={dirty} formId="kit-form" onDiscard={() => setValues(initial)} />
    </form>
  );
}

function Toasts() {
  const [value, setValue] = useState("Contacted");
  const [failNext, setFailNext] = useState(false);
  const { execute, pending } = useReversibleAction<string>({
    run: async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return failNext
        ? { success: false, message: "The server could not save that. Nothing was changed." }
        : { success: true };
    },
    apply: setValue,
    successMessage: (next) => `Status changed to ${next}.`,
  });

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => notify.success("Saved.")}>
          Success toast
        </Button>
        <Button variant="outline" onClick={() => notify.info("For your information.")}>
          Info toast
        </Button>
        <Button variant="outline" onClick={() => notify.error("That did not work.")}>
          Error toast
        </Button>
        <span className="admin-hint">Reversible action (current: {value})</span>
        <Button
          disabled={pending}
          onClick={() => void execute(value === "New" ? "Contacted" : "New", value)}
        >
          <PendingLabel pending={pending} idle="Change value" busy="Saving…" />
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={failNext}
            onChange={(event) => setFailNext(event.target.checked)}
          />
          Make the next save fail
        </label>
      </CardContent>
    </Card>
  );
}

function Dialogs() {
  const [open, setOpen] = useState<"neutral" | "danger" | null>(null);
  return (
    <Card>
      <CardContent className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setOpen("neutral")}>
          Neutral confirm
        </Button>
        <Button variant="destructive" onClick={() => setOpen("danger")}>
          Danger, type to confirm
        </Button>
        <ConfirmDialog
          open={open === "neutral"}
          onOpenChange={(next) => setOpen(next ? "neutral" : null)}
          title="Turn this off?"
          description="Customers can no longer use it. You can turn it back on at any time."
          confirmLabel="Turn off"
          onConfirm={() => setOpen(null)}
        />
        <ConfirmDialog
          open={open === "danger"}
          onOpenChange={(next) => setOpen(next ? "danger" : null)}
          title="Erase personal data?"
          description="This cannot be undone."
          confirmLabel="Erase"
          tone="danger"
          confirmText="person@example.com"
          onConfirm={() => setOpen(null)}
        />
      </CardContent>
    </Card>
  );
}

/** The shared admin components, in their states. */
export function UiKitComponents() {
  return (
    <div className="space-y-10">
      <Block title="Status badges">
        <StatusBadges />
      </Block>
      <Block title="Metric cards">
        <div className="grid gap-4 sm:grid-cols-3">
          <MetricCard label="New inquiries" value={12} hint="last 7 days" href="#metrics" />
          <MetricCard label="Waiting for a reply" value={3} tone="attention" href="#metrics" />
          <MetricCard label="Not clickable" value="—" />
        </div>
      </Block>
      <Block title="Filter bar, search and tabs">
        <FilterBar>
          <SearchInput label="Search the example" placeholder="Search…" />
        </FilterBar>
        <StatusTabs
          label="Example filter"
          tabs={[
            { label: "All", count: 12, href: "#all", active: true },
            { label: "Active", count: 9, href: "#active", active: false },
            { label: "Archived", count: 3, href: "#archived", active: false },
          ]}
        />
      </Block>
      <Block title="Data table (row click, actions menu, empty, loading)">
        <Tables />
      </Block>
      <Block title="Empty state">
        <Card>
          <EmptyState
            icon={PackageIcon}
            title="Nothing here yet"
            description="This is normal until you add one."
            action={<Button size="sm">Add one</Button>}
          />
        </Card>
      </Block>
      <Block title="Form section, field, sticky save bar">
        <FormDemo />
      </Block>
      <Block title="Confirm dialogs">
        <Dialogs />
      </Block>
      <Block title="Toasts and reversible action">
        <Toasts />
      </Block>
    </div>
  );
}
