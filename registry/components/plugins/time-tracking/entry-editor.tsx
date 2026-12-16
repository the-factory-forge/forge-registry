"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/buttons";
import {
  readTimeDraft,
  writeTimeDraft,
  storedTimeDraftSchema,
  useTimeDraftReady,
  type TimeEntryDraft,
} from "@/components/plugins/time-tracking/draft-storage";
import {
  EntryBar,
  ProjectPicker,
  EntryCategoryPicker,
  BillableButton,
  type TimeCreationProps,
  type TimeProject,
} from "@/components/plugins/time-tracking/entry-bar";
import type { TimeLabels } from "@/components/plugins/time-tracking/labels";
import { entryVersion, type TimeEntry } from "@/components/plugins/time-tracking/model";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

function entryDraft(entry: TimeEntry | null) {
  return {
    projectId: entry?.projectId ?? null,
    taskName: entry?.taskName ?? "",
    categoryIds: [...(entry?.categoryIds ?? [])].sort(),
    billable: !!entry?.billable,
  };
}
export type { TimeEntryDraft } from "@/components/plugins/time-tracking/draft-storage";
export type EntryAction = "start" | "update" | "stop" | "pause";

/** Keep newer keystrokes and failed drafts while the host refreshes its canonical entry. */
export function useEntryEditor(
  entry: TimeEntry | null,
  write: (draft: TimeEntryDraft, action: EntryAction) => Promise<void>,
  storageKey?: string,
) {
  const [draft, setDraft] = useState(() => entryDraft(entry));
  const [saved, setSaved] = useState(() => JSON.stringify(entryDraft(entry)));
  const [failed, setFailed] = useState<string>();
  const [failedAction, setFailedAction] = useState<EntryAction>("update");
  const mutation = useOptimisticAction(entry);
  const [recovered, setRecovered] = useState(false);
  const [paused, setPaused] = useState<number | null>(null);
  const [storageError, setStorageError] = useState(false);
  function persist(next: TimeEntryDraft, pause = paused) {
    setStorageError(!writeTimeDraft(storageKey, { draft: next, paused: pause }));
  }
  const ready = useTimeDraftReady();
  const [restoredKey, setRestoredKey] = useState<string>();
  let restoringDraft = false;
  if (ready && storageKey && restoredKey !== storageKey) {
    setRestoredKey(storageKey);
    const stored = readTimeDraft(storageKey, storedTimeDraftSchema);
    if (stored?.paused !== null && stored && !entry) {
      restoringDraft = true;
      setDraft(stored.draft);
      setSaved(JSON.stringify(stored.draft));
      setPaused(stored.paused);
    } else if (stored && JSON.stringify(stored.draft) !== JSON.stringify(entryDraft(entry))) {
      restoringDraft = true;
      setDraft(stored.draft);
      setRecovered(true);
    }
  }
  const current = useRef(draft);
  useLayoutEffect(() => {
    current.current = draft;
  }, [draft]);
  const snapshot = JSON.stringify(draft);
  const dirty = snapshot !== saved;
  const revision = entry ? entryVersion(entry) : null;
  const [source, setSource] = useState(revision);
  if (source !== revision && !mutation.pending) {
    setSource(revision);
    if (!dirty && paused === null && !restoringDraft && !recovered) {
      const next = entryDraft(entry);
      setDraft(next);
      setSaved(JSON.stringify(next));
    }
  }
  async function run(action: EntryAction = "update") {
    if (mutation.pending || (action === "update" && (!entry || !dirty))) return;
    const submitted = current.current;
    if (action === "start" && !submitted.taskName.trim()) return;
    const serialized = JSON.stringify(submitted);
    const startedAt = Date.now();
    setFailed(undefined);
    try {
      await mutation.run(
        (value) =>
          action === "stop" || action === "pause"
            ? null
            : { id: "pending", start: startedAt, end: null, ...value, ...submitted },
        () => write(submitted, action),
        () => {
          setSaved(serialized);
          setRecovered(false);
          const pause =
            action === "pause" ? Math.max(0, startedAt - (entry?.start ?? startedAt)) : null;
          if (action !== "update") setPaused(pause);
          if (pause !== null || JSON.stringify(current.current) !== serialized)
            persist(current.current, pause);
          else setStorageError(!writeTimeDraft(storageKey, undefined));
          if (action === "stop" && JSON.stringify(current.current) === serialized) {
            const empty = entryDraft(null);
            setDraft(empty);
            setSaved(JSON.stringify(empty));
          }
        },
      );
    } catch {
      if (mutation.isCurrent()) {
        setFailed(serialized);
        setFailedAction(action);
      }
    }
  }
  const autosave = useEffectEvent(run);
  useEffect(() => {
    if (!revision || !dirty || mutation.pending || recovered || failed === snapshot) return;
    const timeout = setTimeout(() => void autosave(), 500);
    return () => clearTimeout(timeout);
  }, [revision, dirty, snapshot, mutation.pending, failed, recovered]);
  return {
    draft,
    missingTask: !entry && !draft.taskName.trim(),
    change: (patch: Partial<TimeEntryDraft>) => {
      const next = { ...current.current, ...patch };
      current.current = next;
      persist(next);
      setDraft(next);
    },
    recovered,
    paused,
    storageError,
    discard: () => {
      const next = entryDraft(entry);
      setDraft(next);
      setSaved(JSON.stringify(next));
      setRecovered(false);
      setPaused(null);
      setFailed(undefined);
      setStorageError(!writeTimeDraft(storageKey, undefined));
    },
    run,
    retry: () => run(failedAction),
    value: mutation.value,
    pending: mutation.pending,
    error: failed !== undefined,
    dirty,
  };
}

export function EntryEditorFields({
  editor,
  projects,
  categories,
  labels,
  disabled,
  showSaved = true,
  onCreateProject,
  onCreateCategory,
  children,
}: TimeCreationProps & {
  editor: ReturnType<typeof useEntryEditor>;
  projects: readonly TimeProject[];
  categories: readonly { id: string; name: string }[];
  labels: TimeLabels;
  disabled?: boolean;
  showSaved?: boolean;
  children?: React.ReactNode;
}) {
  const selected = projects.find((p) => p.id === editor.draft.projectId) ?? null;
  const [createdProject, setCreatedProject] = useState<TimeProject | null>(null);
  const project =
    selected ?? (createdProject?.id === editor.draft.projectId ? createdProject : null);
  const pending = !!disabled || editor.pending;
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <EntryBar
        labels={labels}
        pending={!!disabled}
        taskRequired={!editor.value}
        taskName={editor.draft.taskName}
        onTaskChange={(taskName) => editor.change({ taskName })}
        onTaskSubmit={() => void editor.run(editor.value ? "update" : "start")}
      >
        <div className="flex min-w-0 grow items-center gap-1">
          <ProjectPicker
            className="@max-[22rem]/entry:gap-1 @max-[22rem]/entry:px-1.5 @max-[20rem]/entry:gap-0.5 @max-[20rem]/entry:px-1 @max-[20rem]/entry:[&>span[aria-hidden]]:hidden"
            projects={projects}
            selected={project}
            labels={labels}
            disabled={pending}
            onCreate={onCreateProject}
            onSelect={(next) => {
              setCreatedProject(next);
              editor.change({
                projectId: next?.id ?? null,
                billable: !!next && next.allowBillable !== false,
              });
            }}
          />
          <EntryCategoryPicker
            categories={categories}
            value={editor.draft.categoryIds}
            labels={labels}
            disabled={pending}
            onCreate={onCreateCategory}
            onChange={(categoryIds) =>
              editor.change({ categoryIds: [...new Set(categoryIds)].sort() })
            }
          />
          <BillableButton
            className="@max-[32rem]/entry:w-9 @max-[32rem]/entry:[&_svg]:size-4"
            labels={labels}
            value={editor.draft.billable}
            disabled={
              pending || !project || (project.allowBillable === false && !editor.draft.billable)
            }
            onChange={(billable) => editor.change({ billable })}
          />
          {children}
        </div>
      </EntryBar>
      {editor.recovered && (
        <output className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {labels.recoveredDraft}
          <Button
            type="button"
            variant="plain"
            disabled={pending || editor.missingTask}
            onClick={() => void editor.run(editor.value ? "update" : "start")}
          >
            {labels.save}
          </Button>
          <Button type="button" variant="plain" disabled={pending} onClick={editor.discard}>
            {labels.discardDraft}
          </Button>
        </output>
      )}
      {editor.storageError && (
        <p role="alert" className="text-sm text-destructive">
          {labels.draftStorageError}
        </p>
      )}
      {editor.error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          {labels.error}
          <Button
            type="button"
            variant="plain"
            disabled={pending || editor.missingTask}
            onClick={() => void editor.retry()}
          >
            {labels.retry}
          </Button>
        </div>
      ) : (
        (editor.pending || (showSaved && !editor.dirty)) && (
          <output className="block text-xs text-muted-foreground">
            {editor.pending ? labels.saving : labels.saved}
          </output>
        )
      )}
    </div>
  );
}
