"use client";

import Link from "next/link";
import { Fragment, useSyncExternalStore } from "react";
import { HistoryIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
} from "@/features/admin/components/DataTable";
import { RelativeTime } from "@/features/admin/components/RelativeTime";

import type { ActivityEntry } from "../types";
import { groupByDay } from "../utils/activityView";
import { sentenceOfChange } from "../utils/activityLabels";

const noopSubscribe = (): (() => void) => () => undefined;
const COLUMNS = 5;

/** One line of the log in words: "Changed product Sample: price from $149 to $159". */
export function ActivitySentence({ entry }: { entry: ActivityEntry }) {
  const parts = entry.changes.map(sentenceOfChange);

  return (
    <>
      {entry.actionLabel}
      {entry.subject ? <span className="text-ink-950 font-medium"> {entry.subject}</span> : null}
      {parts.length > 0 ? <span className="text-ink-700">: {parts.join(", ")}</span> : null}
      {entry.detail ? <span className="text-ink-600"> ({entry.detail})</span> : null}
    </>
  );
}

/**
 * The entries of one page, grouped by day. Days follow the viewer's own time zone; the server and
 * the first browser render group by UTC, so there is no hydration mismatch. Each time is
 * relative, with the exact time on hover.
 */
export function ActivityList({ entries, now }: { entries: ActivityEntry[]; now: string }) {
  const inBrowser = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const days = groupByDay(entries, new Date(now), inBrowser ? undefined : "UTC");

  return (
    <DataTable className="min-w-[44rem]">
      <caption className="sr-only">Admin activity, newest first</caption>
      <DataTableHeader>
        <DataTableHeadCell>When</DataTableHeadCell>
        <DataTableHeadCell>Who</DataTableHeadCell>
        <DataTableHeadCell>Area</DataTableHeadCell>
        <DataTableHeadCell>What</DataTableHeadCell>
        <DataTableHeadCell className="w-16">
          <span className="sr-only">Link</span>
        </DataTableHeadCell>
      </DataTableHeader>
      <DataTableBody>
        {entries.length === 0 ? (
          <DataTableEmpty
            columns={COLUMNS}
            icon={HistoryIcon}
            title="Nothing recorded"
            description="Nothing was recorded for this month and filter. Try another month or clear the filters."
            action={
              <Link
                href="/admin/activity"
                className="text-brand-600 text-sm font-medium hover:underline"
              >
                Clear filters
              </Link>
            }
          />
        ) : (
          days.map((day) => (
            <Fragment key={day.key}>
              <DataTableRow className="bg-ink-50">
                <DataTableCell
                  colSpan={COLUMNS}
                  className="text-ink-700 py-2 text-xs font-semibold"
                >
                  {day.heading}
                </DataTableCell>
              </DataTableRow>
              {day.entries.map((entry) => (
                <DataTableRow key={entry.id}>
                  <DataTableCell label="When" className="text-ink-700 whitespace-nowrap">
                    <RelativeTime value={entry.timestamp} />
                  </DataTableCell>
                  <DataTableCell label="Who" className="whitespace-nowrap">
                    <span>{entry.actorEmail}</span>
                    {entry.actorRole ? (
                      <Badge variant="outline" className="ml-2 align-middle">
                        {entry.actorRole === "owner" ? "Owner" : "Editor"}
                      </Badge>
                    ) : null}
                  </DataTableCell>
                  <DataTableCell label="Area" hideOnPhone className="text-ink-700">
                    {entry.areaLabel}
                  </DataTableCell>
                  <DataTableCell>
                    <ActivitySentence entry={entry} />
                  </DataTableCell>
                  <DataTableCell>
                    {entry.href ? (
                      <Link
                        href={entry.href}
                        aria-label={`Open: ${entry.actionLabel}${entry.subject ? ` ${entry.subject}` : ""}`}
                        className="text-brand-600 font-medium hover:underline"
                      >
                        Open
                      </Link>
                    ) : null}
                  </DataTableCell>
                </DataTableRow>
              ))}
            </Fragment>
          ))
        )}
      </DataTableBody>
    </DataTable>
  );
}
