"use client";
import { Dialog } from "@base-ui/react/dialog";
import { ChevronDownIcon, ChevronRightIcon, PlayIcon } from "lucide-react";
import { Fragment, useRef, useState } from "react";

import { Button, IconButton, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import type { TeamTimeDashboardData } from "@/components/plugins/time-tracking/dashboard-model";
import {
  formatDuration,
  headingStyle,
  panelStyle,
  workspaceStyle,
} from "@/components/plugins/time-tracking/fields";
import { entryVersion, type TimeEntry } from "@/components/plugins/time-tracking/model";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

const defaultLabels = {
  dashboard: "Dashboard",
  day: "Day",
  recent: "Recent time entries",
  lastSeven: "Last 7 days",
  activity: "Team activity",
  thisWeek: "This week",
  twelveWeeks: "Last 12 weeks",
  today: "Today",
  yesterday: "Yesterday",
  projectTask: "Project / task",
  totalHours: "Total hours",
  billableHours: "Billable hours",
  total: "Total",
  untitled: "Untitled task",
  noProject: "No project",
  emptyRecent: "No entries yet.",
  emptyWeek: "No time recorded this week.",
  play: "Start my timer",
  switchTitle: "Switch your timer?",
  switchMessage: "Your current timer will stop and your selected task will start.",
  cancel: "Cancel",
  confirm: "Switch timer",
  close: "Close",
  error: "Could not start the timer. Refresh and try again.",
};
export type DashboardLabels = typeof defaultLabels;
const dashboardPanelClass = cn(panelStyle, "@max-[32rem]/time-dashboard:p-4");

type RecentEntry = TeamTimeDashboardData["recent"][number];

export function TeamTimeDashboard({
  data,
  locale,
  zone,
  running,
  trackableProjectIds,
  onStart,
  labels,
}: {
  data: TeamTimeDashboardData;
  zone: string;
  locale?: string;
  running: TimeEntry | null;
  trackableProjectIds: readonly string[];
  onStart: (
    projectId: string | null,
    taskName: string,
    expectedRunning: string | null,
  ) => Promise<void>;
  labels?: Partial<DashboardLabels>;
}) {
  const l = { ...defaultLabels, ...labels };
  const [review, setReview] = useState<{ entry: RecentEntry; expected: string } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useMutationAction();
  const date = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: zone });
  const weekday = date({ weekday: "short" });
  const weekdayInitial = date({ weekday: "narrow" });
  const fullDate = date({ dateStyle: "full" });
  const month = date({ month: "short" });
  const week = data.days.slice(-7);
  const lastSeven = data.days
    .filter((d) => d.date <= data.today)
    .slice(-7)
    .reverse();
  const recentPeak = Math.max(1, ...lastSeven.map((d) => d.duration));
  const weeks = Array.from({ length: 12 }, (_, i) => data.days.slice(i * 7, i * 7 + 7));
  const monthLabels = weeks.map((days) =>
    month.format((days.filter((d) => d.date <= data.today).at(-1) ?? days[0]).start),
  );
  const peak = Math.max(1, ...data.days.map((d) => d.duration));
  const weekPeak = Math.max(1, ...week.map((d) => d.duration));
  const colors = [
    "bg-primary/5 ring-1 ring-inset ring-border",
    "bg-primary/25",
    "bg-primary/45",
    "bg-primary/70",
    "bg-primary",
  ];
  const totals = data.projects.reduce(
    (sum, p) => ({ duration: sum.duration + p.duration, billable: sum.billable + p.billable }),
    { duration: 0, billable: 0 },
  );
  const [expanded, setExpanded] = useState<(string | null)[]>([]);
  const error = <ErrorBadge>{l.error}</ErrorBadge>;
  function start(entry: RecentEntry, expected: string | null) {
    void action.run(
      () => onStart(entry.projectId, entry.task, expected),
      () => setReview(null),
    );
  }
  return (
    <section aria-label={l.dashboard} className={cn(workspaceStyle, "@container/time-dashboard")}>
      <h1 className="sr-only">{l.dashboard}</h1>
      <div className="grid grid-cols-1 gap-4 @min-[38rem]/time-dashboard:grid-cols-2 @min-[62rem]/time-dashboard:grid-cols-3">
        <section className={dashboardPanelClass}>
          <h2 className={headingStyle}>{l.recent}</h2>
          {data.recent.length === 0 && (
            <p className="text-sm text-muted-foreground">{l.emptyRecent}</p>
          )}
          <ul className="divide-y divide-border">
            {data.recent.map((entry) => (
              <li
                key={entry.id}
                className="flex min-w-0 items-center gap-2 py-2 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium wrap-anywhere">{entry.task || l.untitled}</p>
                  <p className="wrap-anywhere text-muted-foreground">
                    {entry.employee} · {entry.project ?? l.noProject}
                  </p>
                </div>
                <span className="text-xs whitespace-nowrap tabular-nums">
                  {formatDuration(entry.duration)}
                </span>
                {(entry.projectId === null || trackableProjectIds.includes(entry.projectId)) && (
                  <IconButton
                    label={[
                      l.play,
                      entry.task || l.untitled,
                      entry.project ?? l.noProject,
                      entry.employee,
                    ].join(" · ")}
                    disabled={action.pending}
                    className="rounded-full"
                    onClick={(event) => {
                      if (!running) return start(entry, null);
                      opener.current = event.currentTarget;
                      setReview({ entry, expected: entryVersion(running) });
                    }}
                  >
                    <PlayIcon aria-hidden="true" />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
          {!!action.error && !review && error}
        </section>
        <section className={dashboardPanelClass}>
          <h2 className={headingStyle}>{l.lastSeven}</h2>
          <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_max-content] gap-x-3 gap-y-2.5 text-sm">
            {lastSeven.map((d, i) => (
              <div key={d.date} className="col-span-full grid grid-cols-subgrid items-center">
                <dt className="wrap-anywhere">
                  <time dateTime={d.date}>
                    {i === 0 ? l.today : i === 1 ? l.yesterday : weekday.format(d.start)}
                  </time>
                </dt>
                <dd className="contents">
                  <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary/65"
                      style={{
                        width: (100 * d.duration) / recentPeak + "%",
                      }}
                    />
                  </span>
                  <span className="text-end tabular-nums">{formatDuration(d.duration)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section
          className={cn(
            dashboardPanelClass,
            "@min-[38rem]/time-dashboard:col-span-full @min-[62rem]/time-dashboard:col-span-1",
          )}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={headingStyle}>{l.activity}</h2>
            <span className="text-xs text-muted-foreground">{l.twelveWeeks}</span>
          </div>
          <table
            aria-label={l.activity}
            className="w-full table-fixed border-separate border-spacing-1 text-xs text-muted-foreground"
          >
            <thead>
              <tr>
                <th scope="col" className="w-5">
                  <span className="sr-only">{l.day}</span>
                </th>
                {weeks.map(([d], i) => (
                  <th key={d.date} scope="col" className="text-start font-normal whitespace-nowrap">
                    <span className="sr-only">{fullDate.format(d.start)}</span>
                    <span
                      aria-hidden="true"
                      className={
                        i === 0 && monthLabels[0] !== monthLabels[1]
                          ? "grid justify-end"
                          : undefined
                      }
                    >
                      {i === 0 || monthLabels[i - 1] !== monthLabels[i] ? monthLabels[i] : ""}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {week.map((day, i) => (
                <tr key={day.date}>
                  <th scope="row" className="w-5 text-start font-normal">
                    <abbr className="no-underline" title={weekday.format(day.start)}>
                      {weekdayInitial.format(day.start)}
                    </abbr>
                  </th>
                  {weeks.map((days) => {
                    const d = days[i];
                    const future = d.date > data.today;
                    const label = fullDate.format(d.start) + " · " + formatDuration(d.duration);
                    return (
                      <td
                        key={d.date}
                        title={future ? undefined : label}
                        className={
                          "h-4 rounded-sm " +
                          (future ? "" : colors[Math.ceil((4 * d.duration) / peak)])
                        }
                      >
                        <span className="sr-only">{future ? "—" : label}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <section className={dashboardPanelClass}>
        <h2 className={headingStyle}>{l.thisWeek}</h2>
        <ol className="grid grid-cols-7 gap-1 @min-[32rem]/time-dashboard:gap-3">
          {week.map((d) => (
            <li
              key={d.date}
              className="flex min-w-0 flex-col items-center gap-2 text-center text-xs"
            >
              <span className="tabular-nums">
                {d.date <= data.today ? formatDuration(d.duration) : "—"}
              </span>
              <div
                aria-hidden="true"
                className="flex h-24 w-full items-end justify-center border-b border-border @min-[32rem]/time-dashboard:h-32"
              >
                <div
                  className="w-2/3 max-w-20 rounded-t-sm bg-primary"
                  style={{ height: (100 * d.duration) / weekPeak + "%" }}
                />
              </div>
              <time dateTime={d.date} className="text-muted-foreground">
                {weekday.format(d.start)}
              </time>
            </li>
          ))}
        </ol>
        <table className="w-full table-fixed border-collapse text-start text-sm">
          <caption className="sr-only">
            {l.thisWeek} · {l.projectTask}
          </caption>
          <thead className="border-y border-border text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-1/2 py-3 text-start font-medium">
                {l.projectTask}
              </th>
              {[l.totalHours, l.billableHours].map((h) => (
                <th scope="col" key={h} className="ps-2 text-end font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.projects.map((p) => (
              <Fragment key={p.id}>
                <tr className="border-b border-border">
                  <th scope="row" className="text-start">
                    <Button
                      variant="secondary"
                      className="max-w-full px-0 text-start"
                      aria-expanded={expanded.includes(p.id)}
                      onClick={() =>
                        setExpanded((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                        )
                      }
                    >
                      {expanded.includes(p.id) ? <ChevronDownIcon /> : <ChevronRightIcon />}
                      <span className="wrap-anywhere">{p.name ?? l.noProject}</span>
                    </Button>
                  </th>
                  <td className="text-end tabular-nums">{formatDuration(p.duration)}</td>
                  <td className="text-end tabular-nums">{formatDuration(p.billable)}</td>
                </tr>
                {expanded.includes(p.id) &&
                  p.tasks.map((t) => (
                    <tr key={t.name} className="border-b border-border text-muted-foreground">
                      <th scope="row" className="py-2 ps-6 text-start font-normal wrap-anywhere">
                        {t.name || l.untitled}
                      </th>
                      <td className="text-end tabular-nums">{formatDuration(t.duration)}</td>
                      <td className="text-end tabular-nums">{formatDuration(t.billable)}</td>
                    </tr>
                  ))}
              </Fragment>
            ))}
            {!data.projects.length && (
              <tr>
                <td colSpan={3} className="py-4 text-muted-foreground">
                  {l.emptyWeek}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="border-t border-border font-semibold">
            <tr>
              <th scope="row" className="pt-3 text-start">
                {l.total}
              </th>
              <td className="pt-3 text-end tabular-nums">{formatDuration(totals.duration)}</td>
              <td className="pt-3 text-end tabular-nums">{formatDuration(totals.billable)}</td>
            </tr>
          </tfoot>
        </table>
      </section>
      <Dialog.Root
        open={!!review}
        onOpenChange={(open) => {
          if (!open && !action.pending) setReview(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
          <Dialog.Popup
            initialFocus={cancel}
            finalFocus={opener}
            className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border border-border bg-background p-5 text-foreground shadow-lg"
          >
            <header data-dialog-header className="flex items-center justify-between gap-3">
              <Dialog.Title className={headingStyle}>{l.switchTitle}</Dialog.Title>
              <DialogCloseButton label={l.close} disabled={action.pending} />
            </header>
            <Dialog.Description className="text-sm">{l.switchMessage}</Dialog.Description>
            {review && (
              <p className="text-sm font-medium wrap-anywhere">
                {review.entry.project} · {review.entry.task || l.untitled}
              </p>
            )}
            {!!action.error && error}
            <footer data-dialog-footer className="flex justify-end gap-2">
              <Dialog.Close
                ref={cancel}
                disabled={action.pending}
                className={buttonStyles("outline")}
              >
                {l.cancel}
              </Dialog.Close>
              <Button
                variant="primary"
                disabled={action.pending}
                onClick={() => {
                  if (review) start(review.entry, review.expected);
                }}
              >
                {l.confirm}
              </Button>
            </footer>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
