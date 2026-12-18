"use client";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Temporal } from "temporal-polyfill";

import { Button, IconButton } from "@/components/buttons";
import type { CalendarLabels } from "@/components/plugins/calendar";
import { monthGridStart } from "@/components/plugins/calendar/model";
import { cn } from "@/components/utils/cn";

export interface CalendarMonthProps {
  date: string;
  month: string;
  locale: string;
  labels: Pick<CalendarLabels, "previous" | "next" | "calendar">;
  onChange: (date: string) => void;
  onMonthChange: (month: string) => void;
  counts?: ReadonlyMap<string, number>;
  range?: { from: string; to: string };
  busy?: boolean;
  isDisabled?: (date: string) => boolean;
}
export function CalendarMonth({
  date,
  month,
  locale,
  labels,
  onChange,
  onMonthChange,
  counts,
  range,
  busy = false,
  isDisabled,
}: CalendarMonthProps) {
  const start = Temporal.PlainDate.from(month);
  const gridStart = monthGridStart(start);
  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}T12:00:00Z`));
  return (
    <div className="space-y-3" data-calendar-month>
      <div className="flex items-center justify-between gap-2">
        <IconButton
          label={labels.previous}
          onClick={() => onMonthChange(start.subtract({ months: 1 }).toString())}
        >
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
        </IconButton>
        <span className="font-medium" aria-live="polite">
          {monthLabel}
        </span>
        <IconButton
          label={labels.next}
          onClick={() => onMonthChange(start.add({ months: 1 }).toString())}
        >
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1" aria-busy={busy}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="py-1 text-center text-xs text-muted-foreground">
            {new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(
              new Date(`${gridStart.add({ days: i }).toString()}T12:00:00Z`),
            )}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const day = gridStart.add({ days: i });
          const value = day.toString();
          return (
            <Button
              variant="plain"
              key={value}
              data-date={value}
              disabled={isDisabled?.(value)}
              aria-pressed={range ? value >= range.from && value <= range.to : date === value}
              aria-label={
                new Intl.DateTimeFormat(locale, {
                  dateStyle: "full",
                  timeZone: "UTC",
                }).format(new Date(`${value}T12:00:00Z`)) +
                (counts
                  ? ` · ${labels.calendar}: ${new Intl.NumberFormat(locale).format(counts.get(value) ?? 0)}`
                  : "")
              }
              className={cn(
                "min-h-10 cursor-pointer rounded-lg text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-30 aria-disabled:cursor-not-allowed data-disabled:cursor-not-allowed",
                day.month !== start.month && "text-muted-foreground",
                date === value
                  ? "bg-primary text-primary-foreground"
                  : range && value >= range.from && value <= range.to
                    ? "bg-primary/15 text-foreground"
                    : "hover:bg-accent",
              )}
              onClick={() => onChange(value)}
            >
              {day.day}
              {counts && (
                <span
                  aria-hidden="true"
                  className="block min-h-4 text-xs font-semibold tabular-nums"
                >
                  {counts.get(value) || ""}
                </span>
              )}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
