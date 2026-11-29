"use client";
import { tableFeatures, useTable } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { Temporal } from "temporal-polyfill";

import { Button } from "@/components/buttons";
import type { ReservationLabels } from "@/components/plugins/reservations/labels";
import { localDate, reservationDayCounts } from "@/components/plugins/reservations/model";
import type { ReservationAdminRecord } from "@/components/plugins/reservations/types";
import { cn } from "@/components/utils/cn";
import { tableClass, tableHeaderClass } from "@/components/utils/table-styles";

const yearFeatures = tableFeatures({});
const dayColumns = Array.from({ length: 31 }, (_, index) => ({ id: String(index + 1) }));

export interface ReservationYearViewProps {
  start: string;
  reservations: ReservationAdminRecord[];
  locale: string;
  timeZone: string;
  labels: ReservationLabels;
  onSelectDate: (date: string) => void;
}

export function ReservationYearView({
  start,
  reservations,
  locale,
  timeZone,
  labels,
  onSelectDate,
}: ReservationYearViewProps) {
  const months = useMemo(() => {
    const firstMonth = Temporal.PlainDate.from(start).with({ day: 1 });
    return Array.from({ length: 12 }, (_, index) => firstMonth.add({ months: index }));
  }, [start]);
  const table = useTable({
    features: yearFeatures,
    data: months,
    columns: dayColumns,
    getRowId: (month) => month.toString(),
  });
  const [now] = useState(() => new Date().toISOString());
  const today = localDate(now, timeZone);
  const [focused, setFocused] = useState(() =>
    today >= start && today < months[0].add({ years: 1 }).toString() ? today : start,
  );
  const counts = useMemo(() => {
    return reservationDayCounts(reservations, timeZone);
  }, [reservations, timeZone]);
  const monthFormat = new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const numberFormat = new Intl.NumberFormat(locale);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{labels.yearHelp}</p>
      <div className="max-w-full overflow-x-auto rounded-xl border border-border">
        <table className={cn(tableClass, "min-w-[85rem] table-fixed")}>
          <caption className="sr-only">{labels.year}</caption>
          <colgroup>
            <col className="w-28" />
            {table.getAllLeafColumns().map((column) => (
              <col key={column.id} />
            ))}
          </colgroup>
          <tbody>
            {table.getRowModel().rows.map((row) => {
              const month = row.original;
              return (
                <tr key={row.id}>
                  <th
                    scope="row"
                    className={cn(
                      tableHeaderClass,
                      "sticky left-0 z-10 border-r border-b border-border bg-background py-2 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80",
                    )}
                  >
                    {monthFormat
                      .formatToParts(new Date(`${month.toString()}T12:00:00Z`))
                      .map((part) =>
                        part.type === "month" ? part.value.replace(/\.?$/, ".") : part.value,
                      )
                      .join("")}
                  </th>
                  {row.getAllCells().map((cell) => {
                    const dayOfMonth = Number(cell.column.id);
                    if (dayOfMonth > month.daysInMonth)
                      return (
                        <td
                          key={cell.id}
                          aria-hidden="true"
                          className="border-r border-b border-border bg-muted"
                        />
                      );
                    const day = month.with({ day: dayOfMonth });
                    const date = day.toString();
                    const count = counts.get(date) ?? 0;
                    return (
                      <td key={cell.id} className="border-r border-b border-border p-0">
                        <Button
                          variant="plain"
                          data-date={date}
                          tabIndex={focused === date ? 0 : -1}
                          aria-current={today === date ? "date" : undefined}
                          aria-label={`${dateFormat.format(new Date(`${date}T12:00:00Z`))} · ${labels.calendar}: ${numberFormat.format(count)}`}
                          className={cn(
                            "flex min-h-10 w-full cursor-pointer scroll-mr-1 scroll-ml-28 flex-col items-center justify-center gap-0.5 px-1 py-1 hover:bg-accent focus-visible:relative focus-visible:z-20 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-disabled:cursor-not-allowed",
                            day.dayOfWeek > 5 && "bg-muted/50 text-muted-foreground",
                            count > 0 && "bg-accent text-accent-foreground",
                            today === date && "ring-2 ring-primary ring-inset",
                          )}
                          onFocus={(event) => {
                            setFocused(date);
                            event.currentTarget.scrollIntoView({
                              block: "nearest",
                              inline: "nearest",
                            });
                          }}
                          onClick={() => onSelectDate(date)}
                          onKeyDown={(event) => {
                            const next =
                              event.key === "ArrowRight"
                                ? day.add({ days: 1 })
                                : event.key === "ArrowLeft"
                                  ? day.subtract({ days: 1 })
                                  : event.key === "ArrowDown"
                                    ? day.add({ months: 1 })
                                    : event.key === "ArrowUp"
                                      ? day.subtract({ months: 1 })
                                      : event.key === "Home"
                                        ? day.with({ day: 1 })
                                        : event.key === "End"
                                          ? day.with({ day: day.daysInMonth })
                                          : null;
                            if (next) {
                              event.preventDefault();
                              event.currentTarget
                                .closest("table")
                                ?.querySelector<HTMLButtonElement>(
                                  `button[data-date="${next.toString()}"]`,
                                )
                                ?.focus();
                            }
                          }}
                        >
                          <span className="leading-4">{String(day.day).padStart(2, "0")}</span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "min-h-3 min-w-4 rounded-full px-1 text-[10px] leading-3",
                              count > 0 && "bg-primary font-semibold text-primary-foreground",
                            )}
                          >
                            {count > 0 ? numberFormat.format(count) : ""}
                          </span>
                        </Button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
