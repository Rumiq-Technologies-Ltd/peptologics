"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightIcon, ExternalLinkIcon, PaletteIcon, PlusIcon } from "lucide-react";

import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { searchAdminAction } from "@/features/admin/search/actions/searchActions";
import type { SearchOutcome } from "@/features/admin/search/types";
import { SEARCH_MIN_LENGTH } from "@/features/admin/search/validation/search.schema";
import type { AdminRole } from "@/lib/admin/roles";
import type { AdminTheme } from "@/lib/admin/theme";

import { usePendingNavigation } from "./AdminNavigationProvider";
import { useAdminTheme } from "./ThemeProvider";
import { commandsFor, filterCommands, type CommandEntry } from "./commandItems";

export const SEARCH_DELAY_MS = 250;

interface CommandMenuProps {
  role: AdminRole;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes when the palette closes: what had it before it opened. */
  returnFocusTo: () => HTMLElement | null;
}

/**
 * The command palette (⌘K / Ctrl K). Commands (where to go, what to start) need no server call and
 * are filtered here for the role. Typing 2 or more characters also searches, after a pause, with
 * one request at a time: if a search is still running, only the latest text waits for it. The
 * server checks the role again and decides which groups are searched.
 */
/** One group of the palette's list. It fades in and out and slides to its place as the list changes. */
function GroupMotion({ children }: { children: React.ReactNode }) {
  return (
    <m.div
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      {children}
    </m.div>
  );
}

export default function CommandMenu({ role, open, onOpenChange, returnFocusTo }: CommandMenuProps) {
  const router = useRouter();
  const { start } = usePendingNavigation();
  const { setTheme } = useAdminTheme();
  const [query, setQuery] = useState("");
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [searching, setSearching] = useState(false);

  const term = query.trim();
  const latest = useRef(term);
  const inFlight = useRef(false);
  const waiting = useRef<string | null>(null);

  const commands = useMemo(() => filterCommands(commandsFor(role), query), [role, query]);

  // The search starts after a pause in typing, and only for 2 or more characters.
  useEffect(() => {
    latest.current = term;
    if (term.length < SEARCH_MIN_LENGTH) {
      waiting.current = null;
      return;
    }

    async function run(text: string): Promise<void> {
      if (inFlight.current) {
        waiting.current = text;
        return;
      }
      inFlight.current = true;
      setSearching(true);
      let result: SearchOutcome;
      try {
        result = await searchAdminAction(text);
      } catch {
        result = {
          success: false,
          message: "Search is not available right now. Try again in a moment.",
        };
      }
      inFlight.current = false;

      // Show it only if it still answers what is typed; otherwise run the latest text next.
      if (latest.current === text) setOutcome(result);
      const next = waiting.current;
      waiting.current = null;
      if (next !== null && next === latest.current && next !== text) await run(next);
      else setSearching(false);
    }

    const timer = setTimeout(() => void run(term), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [term]);

  function close(next: boolean): void {
    onOpenChange(next);
    if (!next) {
      setQuery("");
      setOutcome(null);
      setSearching(false);
      waiting.current = null;
    }
  }

  function go(entry: { href: string; external?: boolean; setTheme?: AdminTheme }): void {
    close(false);
    if (entry.setTheme) {
      setTheme(entry.setTheme);
      return;
    }
    if (entry.external) window.open(entry.href, "_blank", "noopener,noreferrer");
    else {
      // The page behind the palette answers at once (selected item, progress bar).
      start(entry.href);
      router.push(entry.href);
    }
  }

  const searched = term.length >= SEARCH_MIN_LENGTH;
  const found = outcome?.success ? outcome.groups : [];
  const resultCount = found.reduce((sum, group) => sum + group.results.length, 0);
  const nothing =
    searched &&
    !searching &&
    commands.length === 0 &&
    outcome !== null &&
    resultCount === 0 &&
    outcome.success;

  const groups: Record<CommandEntry["group"], CommandEntry[]> = {
    "Go to": commands.filter((c) => c.group === "Go to"),
    Actions: commands.filter((c) => c.group === "Actions"),
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={close}
      shouldFilter={false}
      loop
      label="Search or type a command"
      title="Search and commands"
      description="Type to find a page or an action, or to search products, customers and more. Use the arrow keys and Enter."
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        returnFocusTo()?.focus();
      }}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search or type a command"
        aria-label="Search or type a command"
      />
      <CommandList>
        {term.length > 0 && term.length < SEARCH_MIN_LENGTH ? (
          <p className="text-ink-600 px-2 py-2 text-xs">Type 2 or more characters to search.</p>
        ) : null}

        {/* Groups appear, leave and reorder smoothly as the text changes; the keys keep them steady. */}
        <AnimatePresence initial={false}>
          {(["Go to", "Actions"] as const).map((name) =>
            groups[name].length > 0 ? (
              <GroupMotion key={name}>
                <CommandGroup heading={name}>
                  {groups[name].map((entry) => (
                    <CommandItem key={entry.id} value={entry.id} onSelect={() => go(entry)}>
                      {name === "Actions" ? (
                        entry.setTheme ? (
                          <PaletteIcon aria-hidden="true" className="text-ink-600 size-4" />
                        ) : entry.external ? (
                          <ExternalLinkIcon aria-hidden="true" className="text-ink-600 size-4" />
                        ) : (
                          <PlusIcon aria-hidden="true" className="text-ink-600 size-4" />
                        )
                      ) : (
                        <ArrowRightIcon aria-hidden="true" className="text-ink-600 size-4" />
                      )}
                      <span>{name === "Go to" ? `Go to ${entry.label}` : entry.label}</span>
                      {entry.external ? (
                        <span className="sr-only"> (opens in a new tab)</span>
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </GroupMotion>
            ) : null,
          )}

          {found.map((group) => (
            <GroupMotion key={group.type}>
              <CommandGroup heading={group.label}>
                {group.results.map((result) => (
                  <CommandItem
                    key={`${group.type}:${result.id}`}
                    value={`${group.type}:${result.id}`}
                    onSelect={() => go(result)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{result.title}</span>
                      {result.subtitle ? (
                        <span className="text-ink-600 block truncate text-xs">
                          {result.subtitle}
                        </span>
                      ) : null}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </GroupMotion>
          ))}
        </AnimatePresence>

        {searched && searching ? (
          <p className="text-ink-600 px-2 py-2 text-xs" role="status">
            Searching…
          </p>
        ) : null}

        {outcome && !outcome.success && searched ? (
          <p role="alert" className="text-danger px-2 py-2 text-sm">
            {outcome.message}
          </p>
        ) : null}

        {outcome?.success && outcome.partial && searched ? (
          <p className="text-warning px-2 py-2 text-xs">Some results could not be loaded.</p>
        ) : null}

        {nothing ? (
          <p className="text-ink-600 px-2 py-6 text-center text-sm">
            No results for “{term}”. Check the spelling, or try a name, a code or an order number.
          </p>
        ) : null}

        <p className="sr-only" role="status" aria-live="polite">
          {searched && !searching && outcome?.success
            ? `${resultCount} ${resultCount === 1 ? "result" : "results"} found`
            : ""}
        </p>
      </CommandList>
    </CommandDialog>
  );
}
