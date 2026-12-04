"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
  DataTableRowActions,
} from "@/features/admin/components/DataTable";
import { RowActionsButton, RowActionsMenu } from "@/features/admin/components/RowActionsMenu";
import { StatusBadge } from "@/features/admin/components/StatusBadge";
import type { AdminProduct } from "@/features/admin/products/types";
import { moveToEdge } from "@/features/admin/products/utils/productList";
import { cn } from "@/utils/cn";
import { formatCurrency } from "@/utils/formatCurrency";
import { formatStrength } from "@/utils/formatStrength";

import { ProductThumb } from "./ProductThumb";

interface ReorderTableProps {
  /** The products in the working order, top to bottom. */
  products: readonly AdminProduct[];
  onOrderChange: (ids: string[]) => void;
}

/** Rows only move up and down. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

export const REORDER_INSTRUCTIONS =
  "To pick up a product, press Space or Enter on its handle. Use the arrow keys to move it, Space or Enter to drop it, and Escape to cancel.";

function SortableProductRow({
  product,
  position,
  total,
  onMove,
}: {
  product: AdminProduct;
  position: number;
  total: number;
  onMove: (edge: "top" | "bottom") => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: product.id });

  return (
    <DataTableRow
      animated={false}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "bg-white",
        isDragging && "bg-brand-50 shadow-panel relative z-20",
        product.status === "archived" && "text-ink-600",
      )}
    >
      <DataTableCell className="w-24">
        <div className="flex items-center gap-2">
          <Button
            ref={setActivatorNodeRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Reorder ${product.name}`}
            className="cursor-grab touch-none"
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon aria-hidden="true" />
          </Button>
          <span className="admin-data text-ink-600" aria-label={`Position ${position} of ${total}`}>
            {position}
          </span>
        </div>
      </DataTableCell>
      <DataTableCell>
        <div className="flex items-center gap-3">
          <ProductThumb src={product.imageUrl} name={product.name} />
          <span className="font-medium">{product.name}</span>
        </div>
      </DataTableCell>
      <DataTableCell
        label="Web address"
        hideOnPhone
        mono
        className="text-ink-600 max-w-48 truncate"
      >
        {product.slug}
      </DataTableCell>
      <DataTableCell label="Strength" mono>
        {formatStrength(product.strength, product.strengthUnit)}
      </DataTableCell>
      <DataTableCell label="Price" align="right" mono>
        {formatCurrency(product.priceCents)}
      </DataTableCell>
      <DataTableCell label="Status">
        <StatusBadge domain="product" status={product.status} />
      </DataTableCell>
      <DataTableRowActions>
        <RowActionsMenu label={`Actions for ${product.name}`}>
          <RowActionsButton onSelect={() => onMove("top")} disabled={position === 1}>
            Move to top
          </RowActionsButton>
          <RowActionsButton onSelect={() => onMove("bottom")} disabled={position === total}>
            Move to bottom
          </RowActionsButton>
        </RowActionsMenu>
      </DataTableRowActions>
    </DataTableRow>
  );
}

/**
 * The list in reorder mode. Drag with a pointer, or use the keyboard on the handle: Space or
 * Enter picks a row up, the arrow keys move it, Space or Enter drops it, Escape cancels. Moves
 * are announced to screen readers. "Move to top / bottom" in each row's menu does the same
 * without dragging. Nothing is saved here: the parent holds the order until Save.
 */
export function ReorderTable({ products, onOrderChange }: ReorderTableProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = products.map((product) => product.id);
  const nameOf = (id: string | number): string =>
    products.find((product) => product.id === id)?.name ?? "Product";
  const positionOf = (id: string | number): number => ids.indexOf(String(id)) + 1;

  // dnd-kit reports "over" itself right after a pick-up; that must not replace "Picked up".
  const justPickedUp = useRef(false);
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      justPickedUp.current = true;
      return `Picked up ${nameOf(active.id)}. Position ${positionOf(active.id)} of ${ids.length}.`;
    },
    onDragOver: ({ active, over }) => {
      const first = justPickedUp.current;
      justPickedUp.current = false;
      if (!over || (first && over.id === active.id)) return undefined;
      return `${nameOf(active.id)} is now at position ${positionOf(over.id)} of ${ids.length}.`;
    },
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} dropped at position ${positionOf(over.id)} of ${ids.length}.`
        : `${nameOf(active.id)} dropped. Position ${positionOf(active.id)} of ${ids.length}.`,
    onDragCancel: ({ active }) =>
      `Reordering cancelled. ${nameOf(active.id)} is back at position ${positionOf(active.id)} of ${ids.length}.`,
  };

  function handleDragEnd({ active, over }: DragEndEvent): void {
    if (!over || active.id === over.id) return;
    onOrderChange(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  }

  return (
    <DndContext
      id="products-reorder"
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      onDragEnd={handleDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: REORDER_INSTRUCTIONS },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <DataTable className="min-w-[46rem]">
          <DataTableHeader>
            <DataTableHeadCell>Order</DataTableHeadCell>
            <DataTableHeadCell>Product</DataTableHeadCell>
            <DataTableHeadCell>Web address</DataTableHeadCell>
            <DataTableHeadCell>Strength</DataTableHeadCell>
            <DataTableHeadCell align="right">Price</DataTableHeadCell>
            <DataTableHeadCell>Status</DataTableHeadCell>
            <DataTableHeadCell className="w-12">
              <span className="sr-only">Actions</span>
            </DataTableHeadCell>
          </DataTableHeader>
          <DataTableBody>
            {products.map((product, index) => (
              <SortableProductRow
                key={product.id}
                product={product}
                position={index + 1}
                total={products.length}
                onMove={(edge) => onOrderChange(moveToEdge(ids, product.id, edge))}
              />
            ))}
          </DataTableBody>
        </DataTable>
      </SortableContext>
    </DndContext>
  );
}
