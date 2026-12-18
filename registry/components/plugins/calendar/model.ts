import { Temporal } from "temporal-polyfill";

export const calendarViews = ["year", "month", "week", "day", "list"] as const;
export type CalendarView = (typeof calendarViews)[number];
export interface CalendarState {
  view: CalendarView;
  date: string;
}
export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  className?: string;
  /** Attribute a multi-day event to its starting day only in Month and Year. */
  startDayOnly?: boolean;
}

export function monthGridStart(date: Temporal.PlainDate) {
  const first = date.with({ day: 1 });
  return first.subtract({ days: first.dayOfWeek - 1 });
}

/** Half-open instant bounds. List is independent of the displayed date. */
export function getCalendarRange({ view, date }: CalendarState, timeZone: string) {
  if (view === "list") return undefined;
  const day = Temporal.PlainDate.from(date);
  const start =
    view === "year"
      ? day.with({ day: 1 })
      : view === "month"
        ? monthGridStart(day)
        : view === "week"
          ? day.subtract({ days: day.dayOfWeek - 1 })
          : day;
  const end =
    view === "year"
      ? start.add({ years: 1 })
      : start.add({ days: view === "month" ? 42 : view === "week" ? 7 : 1 });
  const instant = (value: Temporal.PlainDate) =>
    value.toZonedDateTime(timeZone).toInstant().toString({ smallestUnit: "millisecond" });
  return { from: instant(start), to: instant(end) };
}

export function indexCalendarDays<T extends Pick<CalendarEvent, "start" | "end" | "startDayOnly">>(
  events: readonly T[],
  timeZone: string,
) {
  const days = new Map<string, T[]>();
  for (const event of events) {
    let day = Temporal.Instant.from(event.start).toZonedDateTimeISO(timeZone).toPlainDate();
    const last = event.startDayOnly
      ? day
      : Temporal.Instant.from(event.end)
          .subtract({ nanoseconds: 1 })
          .toZonedDateTimeISO(timeZone)
          .toPlainDate();
    while (Temporal.PlainDate.compare(day, last) <= 0) {
      const key = day.toString();
      const rows = days.get(key);
      if (rows) rows.push(event);
      else days.set(key, [event]);
      day = day.add({ days: 1 });
    }
  }
  return days;
}
