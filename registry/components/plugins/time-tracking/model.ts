import { Temporal } from "temporal-polyfill";
import { z } from "zod";

export const minimumEntryDuration = 60_000;

export const entryDetails = z.object({
  categoryId: z.uuid().nullish(),
  taskName: z.string().trim().max(250).optional(),
  billable: z.boolean().optional(),
});
export type EntryDetails = z.infer<typeof entryDetails>;

export interface TimeEntry extends EntryDetails {
  id: string;
  projectId: string;
  start: number;
  end: number | null;
}

export interface TimeSheet {
  entries: TimeEntry[];
  running: TimeEntry | null;
  target: number | null;
  normalTarget: number | null;
}

export const instant = z.number().int().min(0).max(253402300799999);
export const entryInput = entryDetails
  .extend({
    projectId: z.string().min(1).max(250),
    start: instant,
    end: instant,
    original: entryDetails
      .extend({ id: z.string(), projectId: z.string(), start: instant, end: instant })
      .optional(),
  })
  .refine((v) => v.end > v.start);
export type EntryInput = z.infer<typeof entryInput>;
export type SaveResult = { saved: true } | { saved: false; conflicts: TimeEntry[]; token: string };
export const monday = (date: string) => {
  const day = Temporal.PlainDate.from(date);
  return day.subtract({ days: day.dayOfWeek - 1 }).toString();
};
export function weekBounds(date: string, zone: string) {
  const day = Temporal.PlainDate.from(monday(date));
  return [day, day.add({ days: 7 })].map((d) => d.toZonedDateTime(zone).epochMilliseconds);
}
export function localTime(ms: number, zone: string) {
  return Temporal.Instant.fromEpochMilliseconds(ms)
    .toZonedDateTimeISO(zone)
    .toPlainDateTime()
    .toString({ smallestUnit: "second" });
}
export function fromLocal(value: string, zone: string) {
  return Temporal.PlainDateTime.from(value).toZonedDateTime(zone, { disambiguation: "reject" })
    .epochMilliseconds;
}
export function entryVersion(row: TimeEntry) {
  const identity = [row.id, row.projectId, row.start, row.end];
  const details =
    row.taskName || row.billable || row.categoryId
      ? [...identity, row.taskName ?? "", !!row.billable]
      : identity;
  return JSON.stringify(row.categoryId ? [...details, row.categoryId] : details);
}

export function planEntry(
  rows: readonly TimeEntry[],
  input: EntryInput,
  now: number,
  confirmation?: string,
) {
  const value = entryInput.parse(input);
  const { start, end, projectId, original } = value;
  if (end > now) throw new Error("INVALID_TIME");
  const previous = original && rows.find((row) => row.id === original.id);
  if (original && (!previous || entryVersion(previous) !== entryVersion(original)))
    throw new Error("STALE_ENTRY");
  if (end - start < minimumEntryDuration)
    return { saved: true as const, remove: [], replacements: [] };
  const conflicts = rows
    .filter(
      (row) => row.id !== original?.id && row.start < end && (row.end === null || row.end > start),
    )
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const taskName = value.taskName ?? previous?.taskName ?? "";
  const billable = value.billable ?? (previous ? !!previous.billable : true);
  const categoryId = value.categoryId === undefined ? previous?.categoryId : value.categoryId;
  const token = JSON.stringify([
    start,
    end,
    projectId,
    taskName,
    billable,
    original?.id,
    conflicts.map(entryVersion),
    ...(categoryId ? [categoryId] : []),
  ]);
  if (conflicts.length && token !== confirmation)
    return { saved: false as const, conflicts, token };
  const replacements: Array<Omit<TimeEntry, "id"> & { id?: string }> = [];
  for (const row of conflicts) {
    if (row.start < start) replacements.push({ ...row, end: start });
    if (row.end === null || row.end > end)
      replacements.push({ ...row, id: row.start < start ? undefined : row.id, start: end });
  }
  replacements.push({
    id: original?.id,
    start,
    end,
    projectId,
    taskName,
    billable,
    ...(categoryId != null && { categoryId }),
  });
  return {
    saved: true as const,
    remove: [...conflicts.map((row) => row.id), ...(original ? [original.id] : [])],
    replacements: replacements.filter(
      (row) => row.end === null || row.end - row.start >= minimumEntryDuration,
    ),
  };
}

export function workedHours(
  entries: readonly TimeEntry[],
  from: number,
  until: number,
  now: number,
) {
  return (
    entries.reduce(
      (total, row) =>
        total + Math.max(0, Math.min(row.end ?? now, until) - Math.max(row.start, from)),
      0,
    ) / 3600000
  );
}

/** A row crossing midnight appears on both days, with only its elapsed time on each day. */
export function dailyEntries(
  entries: readonly TimeEntry[],
  week: string,
  zone: string,
  now: number,
) {
  const first = Temporal.PlainDate.from(monday(week));
  const days = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = first.add({ days: offset });
    const from = date.toZonedDateTime(zone).epochMilliseconds;
    const until = date.add({ days: 1 }).toZonedDateTime(zone).epochMilliseconds;
    const rows = entries
      .filter((row) => row.start < until && (row.end ?? now) > from && row.start <= now)
      .map((row) => ({
        row,
        start: Math.max(row.start, from),
        end: Math.min(row.end ?? now, until),
        running: row.end === null && now < until,
      }))
      .sort((a, b) => b.start - a.start);
    if (rows.length)
      days.push({
        date: date.toString(),
        from,
        rows,
        duration: rows.reduce((total, part) => total + part.end - part.start, 0),
      });
  }
  return days;
}
