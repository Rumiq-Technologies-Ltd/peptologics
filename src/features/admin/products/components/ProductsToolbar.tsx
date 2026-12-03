"use client";

import { useEffect, useRef, useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FilterBar } from "@/features/admin/components/FilterBar";
import { SearchInput } from "@/features/admin/components/SearchInput";
import {
  CATEGORY_LABELS,
  type ProductListFilters,
  type ProductSortKey,
} from "@/features/admin/products/utils/productList";

interface ProductsToolbarProps {
  filters: ProductListFilters;
  /** Called with the new filters; the parent writes them to the address. */
  onChange: (filters: ProductListFilters) => void;
}

const SEARCH_DELAY_MS = 300;

const SORT_LABELS: Record<ProductSortKey, string> = {
  order: "Display order",
  name: "Name",
  "price-asc": "Price, low to high",
  "price-desc": "Price, high to low",
};

/** Search, Category and Sort. Status is the tabs above. Search waits for a pause in typing. */
export function ProductsToolbar({ filters, onChange }: ProductsToolbarProps) {
  const [search, setSearch] = useState(filters.search);
  const latest = useRef(filters);
  useEffect(() => {
    latest.current = filters;
  }, [filters]);

  useEffect(() => {
    if (search === latest.current.search) return;
    const timer = setTimeout(() => onChange({ ...latest.current, search }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, onChange]);

  return (
    <FilterBar>
      <SearchInput
        label="Search by name or web address"
        placeholder="Search name or web address"
        value={search}
        onValueChange={setSearch}
      />
      <Select
        value={filters.category}
        onValueChange={(category) =>
          onChange({ ...filters, category: category as ProductListFilters["category"] })
        }
      >
        <SelectTrigger aria-label="Category" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All categories</SelectItem>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filters.sort}
        onValueChange={(sort) => onChange({ ...filters, sort: sort as ProductSortKey })}
      >
        <SelectTrigger aria-label="Sort by" className="w-52">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterBar>
  );
}
