import { z } from "zod";

import type { TimeEntry } from "@/components/plugins/time-tracking/model";

export const timeReportFilters = z.object({
  timeProject: z.string().max(250).optional().catch(undefined),
  timeCategory: z.string().max(250).optional().catch(undefined),
  timeBillable: z.enum(["yes", "no"]).optional().catch(undefined),
});
export type TimeReportFilters = z.infer<typeof timeReportFilters>;
export function filterTimeEntries(entries: readonly TimeEntry[], filters: TimeReportFilters) {
  return entries.filter(
    (entry) =>
      (!filters.timeProject ||
        (filters.timeProject === "__unassigned__"
          ? entry.projectId === null
          : entry.projectId === filters.timeProject)) &&
      (!filters.timeCategory || (entry.categoryIds ?? []).includes(filters.timeCategory)) &&
      (!filters.timeBillable || !!entry.billable === (filters.timeBillable === "yes")),
  );
}
export function timeReportRows(
  entries: readonly TimeEntry[],
  from: number,
  until: number,
  now: number,
) {
  return entries
    .map((entry) => ({
      ...entry,
      start: Math.max(from, entry.start),
      end: Math.min(until, entry.end ?? now),
    }))
    .filter((entry) => entry.end > entry.start)
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}
function csvCell(value: string | number) {
  let text = String(value);
  if (/^[\t\r\n]|^\s*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function timeReportCsv(
  rows: readonly (TimeEntry & { end: number })[],
  {
    headers,
    projectName,
    categoryName,
    billableName,
  }: {
    headers: readonly string[];
    projectName: (id: string | null) => string;
    categoryName: (id: string) => string;
    billableName: (billable: boolean) => string;
  },
) {
  return (
    "\uFEFF" +
    [
      headers,
      ...rows.map((row) => [
        new Date(row.start).toISOString(),
        new Date(row.end).toISOString(),
        projectName(row.projectId),
        row.taskName ?? "",
        (row.categoryIds ?? []).map(categoryName).join("; "),
        billableName(!!row.billable),
        (row.end - row.start) / 1000,
      ]),
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n") +
    "\r\n"
  );
}
