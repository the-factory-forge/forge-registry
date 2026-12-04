"use client";
import { Clock3Icon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/buttons";
import {
  TimeField,
  TimeSummary,
  fieldStyle,
  panelStyle,
  headingStyle,
} from "@/components/plugins/time-tracking/fields";
import { timeLabels } from "@/components/plugins/time-tracking/labels";
import {
  weekBounds,
  workedHours,
  type EntryDetails,
  type TimeSheet,
} from "@/components/plugins/time-tracking/model";
import {
  TimeEntries,
  useRunningClock,
  type TimeEntriesProps,
} from "@/components/plugins/time-tracking/time-entries";
import { TrackerBar } from "@/components/plugins/time-tracking/tracker-bar";
import { ErrorBadge } from "@/components/status";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export { TeamTimeDashboard } from "@/components/plugins/time-tracking/dashboard";
export { CategoryEditorPage as TimeCategoriesPage } from "@/components/category-editor-page";
export {
  TimeEntries,
  type TimeEntriesProps,
} from "@/components/plugins/time-tracking/time-entries";
export type { TimeLabels } from "@/components/plugins/time-tracking/labels";

export interface TimeTrackingProps extends Omit<TimeEntriesProps, "entries" | "disabled"> {
  sheet: TimeSheet;
  onWeekChange: (date: string) => void;
  onTimer?: (
    projectId: string | null,
    expected: string | null,
    details?: EntryDetails,
  ) => Promise<void>;
  onTarget?: (singleWeek: boolean, minutes: number) => Promise<void>;
}
export function TimeTracking({
  week,
  zone,
  locale,
  sheet,
  projects,
  categories = [],
  onWeekChange,
  onTimer,
  onSave,
  onDelete,
  onTarget,
  labels,
}: TimeTrackingProps) {
  const l = { ...timeLabels, ...labels };
  const now = useRunningClock(sheet.entries, !!sheet.running);
  const action = useMutationAction(week);
  const targetScope = week + ":" + sheet.normalTarget;
  const [targetDraft, setTargetDraft] = useState<{ scope: string; hours: string }>();
  const targetChanged =
    targetDraft?.scope === targetScope &&
    targetDraft.hours !== "" &&
    Math.round(Number(targetDraft.hours) * 60) !== sheet.normalTarget;
  const bounds = weekBounds(week, zone);
  const hours = workedHours(sheet.entries, bounds[0], bounds[1], now);
  const display = (n: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n) + " " + l.hours;
  return (
    <section className="min-w-0 space-y-4 sm:space-y-6">
      <div className={panelStyle}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className={headingStyle + " flex items-center gap-2"}>
            <Clock3Icon className="size-5 text-muted-foreground" aria-hidden="true" />
            {l.title}
          </h1>
          <label className="grid max-w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-sm text-muted-foreground">
            {l.week}
            <input
              className={fieldStyle}
              type="date"
              value={week}
              onChange={(e) => {
                if (e.target.value) {
                  onWeekChange(e.target.value);
                }
              }}
            />
          </label>
        </header>
        {onTimer && (
          <TrackerBar
            key={sheet.running?.id ?? "idle"}
            running={sheet.running}
            categories={categories}
            projects={projects}
            now={now}
            pending={action.pending}
            labels={l}
            onTimer={async (...args) => {
              await action.run(() => onTimer(...args));
            }}
          />
        )}
        <TimeSummary
          items={[
            [l.worked, display(hours)],
            [l.target, sheet.target === null ? l.unset : display(sheet.target / 60)],
            [l.balance, sheet.target === null ? l.unset : display(hours - sheet.target / 60)],
          ]}
        />
      </div>
      <TimeEntries
        key={week}
        week={week}
        zone={zone}
        locale={locale}
        entries={sheet.entries}
        projects={projects}
        categories={categories}
        onSave={onSave}
        onDelete={onDelete}
        labels={labels}
        disabled={action.pending}
      />
      {onTarget && (
        <section className={panelStyle}>
          <h2 className={headingStyle}>{l.settings}</h2>
          <form
            key={targetScope}
            className="flex flex-wrap items-end gap-2 border-t border-border pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!targetChanged) return;
              const minutes = Math.round(Number(new FormData(e.currentTarget).get("hours")) * 60);
              void action.run(
                () => onTarget(false, minutes),
                () => setTargetDraft(undefined),
              );
            }}
          >
            <TimeField name={l.normal} required>
              <input
                name="hours"
                required
                type="number"
                min="0"
                max="168"
                step="any"
                defaultValue={sheet.normalTarget === null ? "" : sheet.normalTarget / 60}
                onChange={(event) =>
                  setTargetDraft({ scope: targetScope, hours: event.target.value })
                }
                className={fieldStyle}
              />
            </TimeField>
            <Button type="submit" disabled={action.pending || !targetChanged}>
              {l.apply}
            </Button>
          </form>
        </section>
      )}
      {!!action.error && <ErrorBadge>{l.error}</ErrorBadge>}
    </section>
  );
}
