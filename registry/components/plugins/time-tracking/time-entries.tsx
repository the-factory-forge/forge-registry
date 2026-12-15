"use client";
import { Dialog } from "@base-ui/react/dialog";
import { CalendarDaysIcon, DollarSignIcon, DownloadIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { NativeSelect } from "@/components/native-select";
import {
  readTimeDraft,
  writeTimeDraft,
  timeDraftKey,
  manualTimeDraftSchema,
  useTimeDraftReady,
} from "@/components/plugins/time-tracking/draft-storage";
import {
  BillableButton,
  isEntryBillable,
  EntryBar,
  ManualTimeRange,
  normalizeClock,
  EntryCategoryPicker,
  ProjectPicker,
  type TimeProject,
  type TimeCreationProps,
} from "@/components/plugins/time-tracking/entry-bar";
import { EntryEditorFields, useEntryEditor } from "@/components/plugins/time-tracking/entry-editor";
import {
  fieldStyle,
  formatDuration,
  headingStyle,
} from "@/components/plugins/time-tracking/fields";
import { timeLabels, type TimeLabels } from "@/components/plugins/time-tracking/labels";
import {
  dailyEntries,
  fromLocal,
  localTime,
  weekBounds,
  type TimeEntry,
  type EntryInput,
  type SaveResult,
} from "@/components/plugins/time-tracking/model";
import {
  filterTimeEntries,
  timeReportCsv,
  timeReportRows,
  type TimeReportFilters,
} from "@/components/plugins/time-tracking/report";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { ErrorBadge } from "@/components/status";
import { submitDialogOnShortcut } from "@/components/utils/dialog-submit";
import { useMutationAction } from "@/components/utils/use-optimistic-action";
type ClosedEntry = TimeEntry & { end: number };
const emptyDraft = {
  id: "",
  taskName: "",
  categoryIds: [] as string[],
  billable: true,
  from: "",
  until: "",
  startDate: "",
  endDate: "",
};
export function useRunningClock(entries: readonly TimeEntry[], running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    if (!running) return;
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [entries, running]);
  return now;
}
export interface TimeEntriesProps extends TimeCreationProps {
  draftScope?: string;
  filters?: TimeReportFilters;
  onFiltersChange?: (filters: TimeReportFilters) => void;
  week: string;
  zone: string;
  locale?: string;
  entries: readonly TimeEntry[];
  projects: readonly TimeProject[];
  categories?: readonly { id: string; name: string }[];
  onSave?: (input: EntryInput, confirmation?: string) => Promise<SaveResult>;
  onDelete?: (entry: TimeEntry) => Promise<void>;
  disabled?: boolean;
  labels?: Partial<TimeLabels>;
}

export function TimeEntries({
  week,
  zone,
  locale,
  entries,
  projects,
  categories = [],
  onSave,
  onDelete,
  onCreateProject,
  onCreateCategory,
  disabled,
  labels,
  draftScope,
  filters = {},
  onFiltersChange,
}: TimeEntriesProps) {
  const l = { ...timeLabels, ...labels };
  const now = useRunningClock(
    entries,
    entries.some((entry) => entry.end === null),
  );
  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const entryAction = useMutationAction(entryDialogOpen ? week : null);
  const manualTask = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const deleteEntry = useRef<TimeEntry | null>(null);
  const [draft, setDraft] = useState<{
    id: string;
    taskName: string;
    billable: boolean;
    categoryIds: string[];
    from: string;
    until: string;
    startDate: string;
    endDate: string;
    original?: ClosedEntry;
  }>(emptyDraft);
  const manualKey = timeDraftKey(draftScope, "manual:" + week);
  const [manualStorageError, setManualStorageError] = useState(false);
  const [manualRecovered, setManualRecovered] = useState(false);
  const ready = useTimeDraftReady();
  const [restoredManualKey, setRestoredManualKey] = useState<string>();
  if (ready && manualKey && restoredManualKey !== manualKey) {
    setRestoredManualKey(manualKey);
    const stored = readTimeDraft(manualKey, manualTimeDraftSchema);
    if (stored && onSave) {
      setDraft(stored);
      setEntryDialogOpen(true);
      setManualRecovered(true);
    }
  }
  const selectedProject = projects.find((p) => p.id === draft.id) ?? null;
  const billable = isEntryBillable(selectedProject, draft.billable, draft.original);
  const [conflict, setConflict] = useState<Extract<SaveResult, { saved: false }> | null>(null);
  const [invalid, setInvalid] = useState(false);
  const bounds = weekBounds(week, zone);
  const startDate =
    draft.startDate ||
    localTime(now >= bounds[0] && now < bounds[1] ? now : bounds[0], zone).slice(0, 10);
  const endDate = draft.endDate || startDate;
  const original = draft.original;
  const pristine =
    !!original &&
    (draft.id || null) === original.projectId &&
    draft.taskName === (original.taskName ?? "") &&
    billable === !!original.billable &&
    JSON.stringify(draft.categoryIds) === JSON.stringify(original.categoryIds ?? []) &&
    `${startDate}T${normalizeClock(draft.from)}` === localTime(original.start, zone) &&
    `${endDate}T${normalizeClock(draft.until)}` === localTime(original.end, zone);
  const stamp = (n: number) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: zone,
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(n);
  const name = (id: string | null) =>
    id === null ? l.noProject : (projects.find((p) => p.id === id)?.name ?? id);
  const deletion = useRecordDeletion({
    items: entries,
    getName: (row) =>
      [
        row.taskName,
        name(row.projectId),
        stamp(row.start),
        row.end === null ? l.running : stamp(row.end),
      ]
        .filter(Boolean)
        .join(" · "),
    onDelete: onDelete
      ? async (id) => {
          const entry = deleteEntry.current;
          if (!entry || entry.id !== id || entry.end === null) throw new Error("STALE_ENTRY");
          await onDelete(entry);
        }
      : undefined,
    label: l.deleteEntry,
    labels: {
      deleteDescription: l.deleteDescription,
      cancel: l.cancel,
      close: l.close,
      confirmDelete: l.delete,
      pending: l.deleting,
      deleted: l.deleted,
      actionError: l.deleteError,
    },
    scope: week,
    disabled: disabled || entryAction.pending,
    returnFocus: listRef,
  });
  const filtered = filterTimeEntries(deletion.items, filters);
  const days = dailyEntries(filtered, week, zone, now);
  const report = timeReportRows(filtered, bounds[0], bounds[1], now);
  const total = report.reduce((sum, row) => sum + row.end - row.start, 0);
  const billableTotal = report.reduce(
    (sum, row) => sum + (row.billable ? row.end - row.start : 0),
    0,
  );
  function exportCsv() {
    const csv = timeReportCsv(report, {
      headers: [
        l.from + " (UTC)",
        l.until + " (UTC)",
        l.project,
        l.task,
        l.category,
        l.billable,
        l.durationSeconds,
      ],
      projectName: name,
      categoryName: (id) => categories.find((c) => c.id === id)?.name ?? id,
      billableName: (value) => (value ? l.billable : l.nonBillable),
    });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "time-" + week + ".csv";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const dayLabel = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const timeLabel = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  function changeDraft(value: Partial<typeof draft>) {
    setConflict(null);
    setInvalid(false);
    const next = { ...draft, ...value };
    setManualStorageError(!writeTimeDraft(manualKey, next));
    setDraft(next);
  }
  function closeEntryDialog() {
    setEntryDialogOpen(false);
    writeTimeDraft(manualKey, undefined);
    setManualRecovered(false);
    setDraft(emptyDraft);
    setConflict(null);
    setInvalid(false);
  }
  function save() {
    if (!onSave || pristine) return;
    let start: number, end: number;
    try {
      const parse = (date: string, time: string, original?: number) => {
        const clock = normalizeClock(time);
        if (!clock) throw new Error();
        const value = date + "T" + clock;
        return original !== undefined && localTime(original, zone) === value
          ? original
          : fromLocal(value, zone);
      };
      start = parse(startDate, draft.from, draft.original?.start);
      end = parse(endDate, draft.until, draft.original?.end);
      if (end <= start || end > Date.now()) throw new Error();
    } catch {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    void entryAction.run(
      () =>
        onSave(
          {
            projectId: draft.id || null,
            taskName: draft.taskName,
            billable,
            categoryIds: draft.categoryIds,
            start,
            end,
            original: draft.original,
          },
          conflict?.token,
        ),
      (result) => {
        if (result.saved) closeEntryDialog();
        else setConflict(result);
      },
    );
  }
  return (
    <Dialog.Root
      open={entryDialogOpen}
      onOpenChange={(open, details) => {
        if (entryAction.pending) {
          details.cancel();
          return;
        }
        if (open) setEntryDialogOpen(true);
        else closeEntryDialog();
      }}
    >
      <section
        ref={listRef}
        tabIndex={-1}
        aria-label={l.entries}
        className="min-w-0 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
          <h2 className={headingStyle}>{l.entries}</h2>
          {onSave && (
            <IconTooltip label={l.addEntry}>
              <Dialog.Trigger
                aria-label={l.addEntry}
                disabled={disabled || deletion.pending}
                className={buttonStyles("primary", "icon")}
              >
                <PlusIcon aria-hidden="true" />
              </Dialog.Trigger>
            </IconTooltip>
          )}
        </header>
        {!days.length && (
          <p className="px-4 py-6 text-sm text-muted-foreground sm:px-6">{l.empty}</p>
        )}
        <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3 sm:px-6">
          {onFiltersChange && (
            <>
              <label className="min-w-0 flex-1 basis-40 text-xs text-muted-foreground">
                {l.filterProject}
                <NativeSelect
                  className={fieldStyle}
                  value={filters.timeProject ?? ""}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, timeProject: e.target.value || undefined })
                  }
                >
                  <option value="">{l.allProjects}</option>
                  <option value="__unassigned__">{l.noProject}</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="min-w-0 flex-1 basis-40 text-xs text-muted-foreground">
                {l.filterCategory}
                <NativeSelect
                  className={fieldStyle}
                  value={filters.timeCategory ?? ""}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, timeCategory: e.target.value || undefined })
                  }
                >
                  <option value="">{l.allCategories}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="min-w-0 flex-1 basis-40 text-xs text-muted-foreground">
                {l.filterBillable}
                <NativeSelect
                  className={fieldStyle}
                  value={filters.timeBillable ?? ""}
                  onChange={(e) =>
                    onFiltersChange({
                      ...filters,
                      timeBillable:
                        e.target.value === "yes" || e.target.value === "no"
                          ? e.target.value
                          : undefined,
                    })
                  }
                >
                  <option value="">{l.allTime}</option>
                  <option value="yes">{l.billable}</option>
                  <option value="no">{l.nonBillable}</option>
                </NativeSelect>
              </label>
            </>
          )}
          <Button type="button" variant="outline" disabled={!report.length} onClick={exportCsv}>
            <DownloadIcon className="size-4" aria-hidden="true" />
            {l.exportCsv}
          </Button>
          <output className="w-full text-sm tabular-nums">
            {l.filteredTotal}: {formatDuration(total)} · {l.billable}:{" "}
            {formatDuration(billableTotal)}
          </output>
        </div>
        {days.map((day) => (
          <div key={day.date}>
            <div className="flex items-center justify-between gap-3 bg-muted/50 px-4 py-2 text-sm sm:px-6">
              <h3 className="flex items-center gap-2 font-medium">
                <CalendarDaysIcon aria-hidden="true" className="size-4 text-muted-foreground" />
                <time dateTime={day.date}>{dayLabel.format(day.from)}</time>
              </h3>
              <span className="font-medium tabular-nums">{formatDuration(day.duration)}</span>
            </div>
            <ul className="divide-y divide-border">
              {day.rows.map(({ row, start, end, running }) => (
                <li
                  key={row.id}
                  data-entry-id={row.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-6"
                >
                  {onSave && row.end !== null ? (
                    <InlineEntry
                      draftScope={draftScope}
                      key={row.id}
                      entry={{ ...row, end: row.end }}
                      onSave={onSave}
                      projects={projects}
                      categories={categories}
                      labels={l}
                      disabled={disabled || deletion.pending || entryAction.pending}
                      onCreateProject={onCreateProject}
                      onCreateCategory={onCreateCategory}
                    />
                  ) : (
                    <div className="min-w-0 basis-full text-sm sm:flex-1">
                      {row.taskName && (
                        <strong className="me-3 font-medium break-words">{row.taskName}</strong>
                      )}
                      <span className="text-muted-foreground">{name(row.projectId)}</span>
                      {!!row.categoryIds?.length && (
                        <span className="ms-2 text-xs text-muted-foreground">
                          {categories
                            .filter((c) => row.categoryIds?.includes(c.id))
                            .map((c) => c.name)
                            .join(", ")}
                        </span>
                      )}
                    </div>
                  )}
                  <span
                    title={row.billable ? l.billable : l.nonBillable}
                    className={row.billable ? "text-primary" : "text-muted-foreground"}
                  >
                    <DollarSignIcon className="size-4" aria-hidden="true" />
                    <span className="sr-only">{row.billable ? l.billable : l.nonBillable}</span>
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {timeLabel.format(start)} – {running ? l.running : timeLabel.format(end)}
                  </span>
                  <span className="ms-auto text-sm font-medium tabular-nums sm:ms-0">
                    {formatDuration(end - start)}
                  </span>
                  {(onSave || onDelete) && (
                    <div className="ms-auto flex shrink-0 items-center gap-2 sm:ms-0">
                      {onSave && (
                        <IconTooltip label={l.edit}>
                          <Dialog.Trigger
                            className={buttonStyles("outline", "icon")}
                            aria-label={l.edit}
                            disabled={disabled || deletion.pending || row.end === null}
                            onClick={() => {
                              if (row.end === null) return;
                              const start = localTime(row.start, zone);
                              const end = localTime(row.end, zone);
                              changeDraft({
                                id: row.projectId ?? "",
                                taskName: row.taskName ?? "",
                                billable: !!row.billable,
                                categoryIds: row.categoryIds ?? [],
                                startDate: start.slice(0, 10),
                                endDate: end.slice(0, 10),
                                from: start.slice(11),
                                until: end.slice(11),
                                original: { ...row, end: row.end },
                              });
                            }}
                          >
                            <PencilIcon aria-hidden="true" />
                          </Dialog.Trigger>
                        </IconTooltip>
                      )}
                      {onDelete && (
                        <RecordDeleteButton
                          label={l.deleteEntry}
                          disabled={
                            disabled || deletion.pending || entryAction.pending || row.end === null
                          }
                          onClick={(event) => {
                            deleteEntry.current = { ...row };
                            deletion.open(row.id, event.currentTarget);
                          }}
                        />
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      {deletion.dialog}
      {onSave && (
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
          <Dialog.Popup
            initialFocus={manualTask}
            onKeyDownCapture={submitDialogOnShortcut}
            className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-lg"
          >
            <header
              data-dialog-header
              className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5"
            >
              <Dialog.Title className="min-w-0 text-lg font-semibold">
                {draft.original ? l.edit : l.manual}
              </Dialog.Title>
              <DialogCloseButton label={l.close} disabled={entryAction.pending} />
            </header>
            <form
              className="flex min-h-0 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <div className="min-h-0 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
                {manualStorageError && (
                  <p role="alert" className="text-sm text-destructive">
                    {l.draftStorageError}
                  </p>
                )}
                {manualRecovered && (
                  <output className="block text-sm text-muted-foreground">
                    {l.recoveredDraft}
                  </output>
                )}
                <EntryBar
                  labels={l}
                  pending={entryAction.pending}
                  taskRef={manualTask}
                  taskName={draft.taskName}
                  onTaskChange={(taskName) => changeDraft({ taskName })}
                  timeRange={
                    <ManualTimeRange
                      from={draft.from}
                      until={draft.until}
                      startDate={startDate}
                      endDate={endDate}
                      onChange={changeDraft}
                      disabled={entryAction.pending}
                      labels={l}
                    />
                  }
                >
                  <ProjectPicker
                    projects={projects}
                    selected={selectedProject}
                    labels={l}
                    disabled={entryAction.pending}
                    onCreate={onCreateProject}
                    onSelect={(project) =>
                      changeDraft({
                        id: project?.id ?? "",
                        billable: !!project && project.allowBillable !== false,
                      })
                    }
                  />
                  <EntryCategoryPicker
                    categories={categories}
                    labels={l}
                    disabled={entryAction.pending}
                    value={draft.categoryIds}
                    onCreate={onCreateCategory}
                    onChange={(categoryIds) => changeDraft({ categoryIds })}
                  />
                  <BillableButton
                    labels={l}
                    value={billable}
                    disabled={
                      entryAction.pending ||
                      !selectedProject ||
                      selectedProject.allowBillable === false
                    }
                    onChange={(billable) => changeDraft({ billable })}
                  />
                </EntryBar>
                {invalid && (
                  <p role="alert" className="text-destructive">
                    {l.invalid}
                  </p>
                )}
                {conflict && (
                  <div
                    role="alert"
                    className="space-y-2 rounded-lg bg-status-pending p-3 text-sm text-status-pending-foreground"
                  >
                    <p className="font-medium">{l.overlap}</p>
                    <ul className="list-inside list-disc">
                      {conflict.conflicts.map((row) => (
                        <li key={row.id}>
                          {name(row.projectId)} · {stamp(row.start)} –{" "}
                          {row.end === null ? l.running : stamp(row.end)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {!!entryAction.error && <ErrorBadge>{l.error}</ErrorBadge>}
              </div>
              <footer
                data-dialog-footer
                className="flex shrink-0 flex-wrap justify-end gap-2 px-4 pb-4 sm:px-6 sm:pb-5"
              >
                <Dialog.Close
                  type="button"
                  className={buttonStyles("outline")}
                  disabled={entryAction.pending}
                >
                  {l.cancel}
                </Dialog.Close>
                <Button type="submit" variant="primary" disabled={entryAction.pending || pristine}>
                  {conflict ? l.confirm : l.save}
                </Button>
              </footer>
            </form>
          </Dialog.Popup>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}

function InlineEntry({
  entry,
  onSave,
  draftScope,
  ...props
}: TimeCreationProps & {
  draftScope?: string;
  entry: ClosedEntry;
  onSave: NonNullable<TimeEntriesProps["onSave"]>;
  projects: TimeEntriesProps["projects"];
  categories: NonNullable<TimeEntriesProps["categories"]>;
  labels: TimeLabels;
  disabled?: boolean;
}) {
  const editor = useEntryEditor(
    entry,
    async (draft) => {
      const result = await onSave({
        ...draft,
        start: entry.start,
        end: entry.end,
        original: entry,
      });
      if (!result.saved) throw new Error("STALE_ENTRY");
    },
    timeDraftKey(draftScope, "entry:" + entry.id),
  );
  return (
    <form
      className="min-w-0 basis-full sm:flex-1"
      aria-label={props.labels.edit}
      onSubmit={(e) => {
        e.preventDefault();
        void editor.run();
      }}
    >
      <EntryEditorFields editor={editor} {...props} />
    </form>
  );
}
