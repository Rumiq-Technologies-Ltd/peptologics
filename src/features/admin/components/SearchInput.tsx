"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/utils/cn";

interface SearchInputProps {
  /** Accessible name; the box shows no visible label. */
  label: string;
  placeholder?: string;
  name?: string;
  /** Controlled use. Leave out for an uncontrolled box inside a plain GET form. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

/** A search box with a leading icon and a clear button once something is typed. */
export function SearchInput({
  label,
  placeholder,
  name,
  value,
  defaultValue = "",
  onValueChange,
  className,
}: SearchInputProps) {
  const id = useId();
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;

  function change(next: string): void {
    setInner(next);
    onValueChange?.(next);
  }

  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <SearchIcon
        aria-hidden="true"
        className="text-ink-600 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
      />
      <Input
        id={id}
        name={name}
        type="search"
        value={current}
        placeholder={placeholder}
        onChange={(event) => change(event.target.value)}
        className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {current ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => change("")}
          className="text-ink-600 hover:text-ink-950 focus-visible:ring-ring absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md outline-none focus-visible:ring-[3px]"
        >
          <XIcon aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
