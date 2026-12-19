"use client";
import FullCalendar from "@fullcalendar/react";
import classicTheme from "@fullcalendar/react/themes/classic";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { Temporal } from "temporal-polyfill";

import { Button, IconButton } from "@/components/buttons";
import { LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import {
  calendarViews,
  getCalendarRange,
  indexCalendarDays,
  type CalendarEvent,
  type CalendarState,
  type CalendarView,
} from "@/components/plugins/calendar/model";
import { CalendarMonth } from "@/components/plugins/calendar/month";
import { CalendarYear } from "@/components/plugins/calendar/year";
import { ErrorBadge } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";

import "./calendar.css";

export {
  calendarViews,
  getCalendarRange,
  type CalendarEvent,
  type CalendarState,
  type CalendarView,
};
export { CalendarMonth, type CalendarMonthProps } from "@/components/plugins/calendar/month";

export const calendarLabels = {
  calendar: "Events",
  year: "Year",
  month: "Month",
  week: "Week",
  day: "Day",
  list: "List",
  yearHelp: "Select a date to open its events. Badges show event counts. Weekends are shaded.",
  today: "Today",
  previous: "Previous",
  next: "Next",
  loading: "Loading",
  error: "Could not load events.",
  emptyCalendar: "No events on this date.",
  emptyList: "No events found.",
};
export type CalendarLabels = typeof calendarLabels;

export interface CalendarProps<T extends CalendarEvent = CalendarEvent> {
  state: CalendarState;
  onStateChange: (state: CalendarState) => void;
  timeZone: string;
  locale?: string;
  labels?: Partial<CalendarLabels>;
  events?: readonly T[];
  loading?: boolean;
  failed?: boolean;
  /** Override the status when an external toolbar already reports the read. */
  feedback?: ReactNode;
  onEventSelect?: (event: T) => void;
  renderEvent?: (event: T) => ReactNode;
  listFooter?: ReactNode;
  className?: string;
}

const mobileQuery = "(max-width: 639px)";
function subscribeMobile(callback: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function TimeGrid<T extends CalendarEvent>({
  state,
  locale,
  timeZone,
  events,
  onEventSelect,
}: CalendarProps<T>) {
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(mobileQuery).matches,
    () => undefined,
  );
  if (mobile === undefined) return <LoadingSkeleton className="h-96" />;
  return (
    <FullCalendar
      key={`${state.view}/${state.date}/${timeZone}`}
      plugins={[classicTheme, timeGridPlugin]}
      initialView={state.view === "week" ? "timeGridWeek" : "timeGridDay"}
      initialDate={state.date}
      locale={locale}
      timeZone={timeZone}
      headerToolbar={false}
      height={mobile ? "auto" : 640}
      firstDay={1}
      allDaySlot={false}
      scrollTime="08:00:00"
      editable={false}
      eventInteractive={!!onEventSelect}
      eventClass={(info) =>
        cn(
          "rounded-md border px-1 text-xs focus-visible:outline-2 focus-visible:outline-ring",
          info.event.extendedProps.className ?? "bg-primary text-primary-foreground",
        )
      }
      events={events?.map(({ id, title, start, end, className }) => ({
        id,
        title,
        start,
        end,
        extendedProps: { className },
      }))}
      eventClick={({ event }) => {
        const selected = events?.find((item) => item.id === event.id);
        if (selected) onEventSelect?.(selected);
      }}
    />
  );
}

function CalendarNavigation({
  state,
  onStateChange,
  labels,
  locale,
  timeZone,
}: Pick<CalendarProps, "state" | "onStateChange" | "timeZone"> & {
  labels: CalendarLabels;
  locale: string;
}) {
  const { view, date } = state;
  const range = getCalendarRange(state, timeZone);
  if (!range) return null;
  const today = Temporal.Now.plainDateISO(timeZone).toString();
  const change = (step: number) => {
    const day = Temporal.PlainDate.from(date);
    onStateChange({
      view,
      date: day
        .add(view === "year" ? { years: step } : { days: step * (view === "week" ? 7 : 1) })
        .toString(),
    });
  };
  const format = new Intl.DateTimeFormat(locale, {
    timeZone,
    year: "numeric",
    month: view === "week" || view === "year" ? "short" : "long",
    day: view === "year" ? undefined : "numeric",
  });
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {view !== "month" && (
        <>
          <IconButton label={labels.previous} onClick={() => change(-1)}>
            <ChevronLeftIcon aria-hidden="true" />
          </IconButton>
          <IconButton label={labels.next} onClick={() => change(1)}>
            <ChevronRightIcon aria-hidden="true" />
          </IconButton>
        </>
      )}
      <Button disabled={date === today} onClick={() => onStateChange({ view, date: today })}>
        {labels.today}
      </Button>
      {view !== "month" && (
        <h2 className="text-lg font-semibold" aria-live="polite">
          {format.formatRange(Date.parse(range.from), Date.parse(range.to) - 1)}
        </h2>
      )}
    </div>
  );
}

export function Calendar<T extends CalendarEvent>(props: CalendarProps<T>) {
  const {
    state,
    onStateChange,
    timeZone,
    locale = "en",
    events,
    loading,
    failed,
    onEventSelect,
    renderEvent,
    listFooter,
    className,
  } = props;
  const { view, date } = state;
  const labels = { ...calendarLabels, ...props.labels };
  const days = useMemo(
    () =>
      events && (view === "month" || view === "year")
        ? indexCalendarDays(events, timeZone)
        : undefined,
    [events, timeZone, view],
  );
  const counts = useMemo(
    () => days && new Map(Array.from(days, ([day, items]) => [day, items.length])),
    [days],
  );
  const selectDate = (date: string) => onStateChange({ view, date });
  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });
  const feedback =
    props.feedback !== undefined ? (
      props.feedback
    ) : failed ? (
      <ErrorBadge polite>{labels.error}</ErrorBadge>
    ) : (
      <LoadingBadge label={labels.loading} />
    );
  function rows(items: readonly T[] | undefined, empty: string) {
    if (!items) return feedback;
    if (!items.length) return <output>{empty}</output>;
    return (
      <ul className="divide-y divide-border">
        {items.map((item) => {
          const content = renderEvent ? (
            renderEvent(item)
          ) : (
            <span className="min-w-0 space-y-1">
              <span className="block text-sm font-medium wrap-anywhere">{item.title}</span>
              <span className="block text-sm text-muted-foreground">
                {format.formatRange(new Date(item.start), new Date(item.end))}
              </span>
            </span>
          );
          return (
            <li key={item.id}>
              {onEventSelect ? (
                <Button
                  variant="plain"
                  className="flex w-full cursor-pointer flex-wrap items-start justify-between gap-2 rounded-lg px-2 py-3 text-left focus-visible:outline-2 focus-visible:outline-ring enabled:hover:bg-accent disabled:cursor-not-allowed"
                  disabled={loading || failed}
                  onClick={() => onEventSelect(item)}
                >
                  {content}
                </Button>
              ) : (
                <div className="px-2 py-3">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <Tabs.Root
      value={view}
      onValueChange={(view: CalendarView) => onStateChange({ view, date })}
      className={cn("forge-calendar min-w-0 rounded-xl border border-border p-3", className)}
    >
      <Tabs.List aria-label={labels.calendar} className="mb-4">
        {calendarViews.map((key) => (
          <Tabs.Tab key={key} value={key}>
            {labels[key]}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      <Tabs.Panel value={view} className="min-w-0 overflow-x-auto">
        <CalendarNavigation
          state={state}
          onStateChange={onStateChange}
          timeZone={timeZone}
          labels={labels}
          locale={locale}
        />
        {view === "list" ? (
          <section aria-label={labels.list} aria-busy={loading} className="space-y-3">
            <div className="min-h-40">{rows(events, labels.emptyList)}</div>
            {listFooter}
          </section>
        ) : view === "month" ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
            <CalendarMonth
              date={date}
              month={Temporal.PlainDate.from(date).with({ day: 1 }).toString()}
              onChange={selectDate}
              onMonthChange={selectDate}
              counts={counts}
              locale={locale}
              labels={labels}
            />
            <section className="min-w-0 space-y-3" aria-busy={loading}>
              <h2 className="font-medium">
                {new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(
                  new Date(`${date}T12:00:00Z`),
                )}
              </h2>
              {rows(days && (days.get(date) ?? []), labels.emptyCalendar)}
            </section>
          </div>
        ) : !events ? (
          failed ? (
            feedback
          ) : (
            <div aria-busy="true" className="space-y-4">
              {feedback}
              <LoadingSkeleton className="h-96" />
            </div>
          )
        ) : view === "year" ? (
          counts && (
            <CalendarYear
              key={date.slice(0, 7)}
              start={date.slice(0, 7) + "-01"}
              counts={counts}
              locale={locale}
              labels={labels}
              timeZone={timeZone}
              onSelectDate={(date) => onStateChange({ view: "day", date })}
            />
          )
        ) : (
          <TimeGrid {...props} locale={locale} />
        )}
      </Tabs.Panel>
    </Tabs.Root>
  );
}
