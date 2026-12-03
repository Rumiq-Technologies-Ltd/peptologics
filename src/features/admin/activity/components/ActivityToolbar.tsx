"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FilterBar } from "@/features/admin/components/FilterBar";
import { SearchInput } from "@/features/admin/components/SearchInput";
import { cn } from "@/utils/cn";

import { ACTIVITY_AREAS } from "../utils/areas";
import { buildActivityHref, formatMonthLabel } from "../utils/activityView";

interface ActivityToolbarProps {
  /** The month shown, `yyyy-mm`. */
  month: string;
  /** The months on offer, newest first. The first is the default and keeps the address short. */
  months: readonly string[];
  person: string;
  area: string;
  children?: React.ReactNode;
}

const SEARCH_DELAY_MS = 300;
const ALL_AREAS = "all";

/**
 * Month, person and area. Every change writes the address and the page reads the log again, so
 * there is no Show button. A change of filter starts again from the newest entries.
 */
export function ActivityToolbar({ month, months, person, area, children }: ActivityToolbarProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [typed, setTyped] = useState(person);
  const latest = useRef({ month, person, area });
  useEffect(() => {
    latest.current = { month, person, area };
  }, [month, person, area]);

  const navigate = useCallback(
    (next: { month: string; person: string; area: string }): void => {
      startNavigation(() =>
        router.replace(buildActivityHref(next, undefined, months[0]), { scroll: false }),
      );
    },
    [router, months],
  );

  // Typing waits for a pause before it writes the address.
  useEffect(() => {
    if (typed === latest.current.person) return;
    const timer = setTimeout(
      () => navigate({ ...latest.current, person: typed.trim() }),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [typed, navigate]);

  return (
    <div className={cn(navigating && "opacity-70 transition-opacity")}>
      <FilterBar>
        <Select value={month} onValueChange={(next) => navigate({ month: next, person, area })}>
          <SelectTrigger aria-label="Month" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((value) => (
              <SelectItem key={value} value={value}>
                {formatMonthLabel(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={area || ALL_AREAS}
          onValueChange={(next) =>
            navigate({ month, person, area: next === ALL_AREAS ? "" : next })
          }
        >
          <SelectTrigger aria-label="Area" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_AREAS}>All areas</SelectItem>
            {ACTIVITY_AREAS.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SearchInput
          label="Person (email contains)"
          placeholder="Person (email contains)"
          value={typed}
          onValueChange={setTyped}
        />
      </FilterBar>
      {children}
    </div>
  );
}
