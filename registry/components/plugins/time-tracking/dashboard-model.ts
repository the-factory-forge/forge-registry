import { Temporal } from "temporal-polyfill";

import type { TimeEntry } from "@/components/plugins/time-tracking/model";

type Named = { id: string; name: string };
export type DashboardScope = { employees: readonly Named[]; projects: readonly Named[] };
export type TeamEntry = TimeEntry & { employeeId: string };
export const recentEntryLimit = 4;

export function dashboardPeriod(zone: string, now: number) {
  const today = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(zone).toPlainDate();
  const week = today.subtract({ days: today.dayOfWeek - 1 });
  return { today, week, first: week.subtract({ weeks: 11 }) };
}

interface Totals {
  duration: number;
  billable: number;
}

export function summarizeTeamTime(
  entries: readonly TeamEntry[],
  recent: readonly TeamEntry[],
  scope: DashboardScope,
  zone: string,
  now: number,
) {
  const { first, week, today } = dashboardPeriod(zone, now);
  const days = Array.from({ length: 84 }, (_, i) => {
    const date = first.add({ days: i });
    return {
      date: date.toString(),
      start: date.toZonedDateTime(zone).epochMilliseconds,
      duration: 0,
    };
  });
  const employees = new Map(scope.employees.map((e) => [e.id, e.name]));
  const projects = new Map(scope.projects.map((p) => [p.id, p.name]));
  const visible = (e: TeamEntry) =>
    employees.has(e.employeeId) && (e.projectId === null || projects.has(e.projectId));
  const groups = new Map<string | null, Totals & { tasks: Map<string, Totals> }>();
  const weekStart = week.toZonedDateTime(zone).epochMilliseconds;
  for (const entry of entries) {
    if (!visible(entry)) continue;
    const start = Math.max(entry.start, days[0].start);
    const end = Math.min(entry.end ?? now, now);
    if (end <= start) continue;
    let dayIndex = days.length - 1;
    while (dayIndex > 0 && days[dayIndex].start > start) dayIndex--;
    for (let i = dayIndex; i < days.length && days[i].start < end; i++) {
      days[i].duration += Math.min(end, days[i + 1]?.start ?? now) - Math.max(start, days[i].start);
    }
    const duration = end - Math.max(start, weekStart);
    if (duration <= 0) continue;
    const billable = entry.billable ? duration : 0;
    const group = groups.get(entry.projectId) ?? {
      duration: 0,
      billable: 0,
      tasks: new Map<string, Totals>(),
    };
    const taskName = entry.taskName ?? "";
    const task = group.tasks.get(taskName) ?? { duration: 0, billable: 0 };
    task.duration += duration;
    task.billable += billable;
    group.tasks.set(taskName, task);
    group.duration += duration;
    group.billable += billable;
    groups.set(entry.projectId, group);
  }
  return {
    today: today.toString(),
    days,
    recent: recent
      .filter((e) => visible(e) && e.start <= now)
      .sort((a, b) => b.start - a.start || b.id.localeCompare(a.id))
      .slice(0, recentEntryLimit)
      .map((e) => ({
        id: e.id,
        employee: employees.get(e.employeeId)!,
        projectId: e.projectId,
        project: e.projectId === null ? null : projects.get(e.projectId)!,
        task: e.taskName ?? "",
        duration: Math.max(0, Math.min(e.end ?? now, now) - e.start),
      })),
    projects: Array.from(groups, ([id, group]) => ({
      id,
      name: id === null ? null : projects.get(id)!,
      duration: group.duration,
      billable: group.billable,
      tasks: Array.from(group.tasks, ([name, totals]) => ({ name, ...totals })).sort(
        (a, b) => b.duration - a.duration || a.name.localeCompare(b.name),
      ),
    })).sort((a, b) => b.duration - a.duration || (a.name ?? "").localeCompare(b.name ?? "")),
  };
}
export type TeamTimeDashboardData = ReturnType<typeof summarizeTeamTime>;
