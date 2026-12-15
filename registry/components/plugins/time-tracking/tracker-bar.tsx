"use client";
import { PauseIcon, PlayIcon, SquareIcon } from "lucide-react";

import { IconButton } from "@/components/buttons";
import type { TimeLabels, TimeTrackingProps } from "@/components/plugins/time-tracking";
import { ConnectTimeTrackingExtension } from "@/components/plugins/time-tracking/connect-extension";
import { timeDraftKey } from "@/components/plugins/time-tracking/draft-storage";
import {
  type TimeCreationProps,
  type TimeProject,
} from "@/components/plugins/time-tracking/entry-bar";
import { EntryEditorFields, useEntryEditor } from "@/components/plugins/time-tracking/entry-editor";
import { entryVersion, type TimeEntry } from "@/components/plugins/time-tracking/model";

export * from "@/components/plugins/time-tracking/entry-bar";

export function TrackerBar({
  running,
  projects,
  categories,
  now,
  labels,
  pending,
  onTimer,
  onCreateProject,
  onCreateCategory,
  draftScope,
}: TimeCreationProps & {
  draftScope?: string;
  running: TimeEntry | null;
  projects: readonly TimeProject[];
  categories: NonNullable<TimeTrackingProps["categories"]>;
  now: number;
  labels: TimeLabels;
  pending: boolean;
  onTimer: NonNullable<TimeTrackingProps["onTimer"]>;
}) {
  const editor = useEntryEditor(
    running,
    async ({ projectId, ...details }, action) => {
      await onTimer(
        projectId,
        running ? entryVersion(running) : null,
        details,
        action === "pause" ? "stop" : action,
      );
    },
    timeDraftKey(draftScope, "timer"),
  );
  const seconds = editor.value
    ? Math.max(0, Math.floor((now - editor.value.start) / 1000))
    : Math.floor((editor.paused ?? 0) / 1000);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <form
      aria-label={labels.title}
      className="flex min-w-0 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) void editor.run(running ? "update" : "start");
      }}
    >
      <EntryEditorFields
        showSaved={false}
        editor={editor}
        projects={projects}
        categories={categories}
        labels={labels}
        disabled={pending}
        onCreateProject={onCreateProject}
        onCreateCategory={onCreateCategory}
      >
        {editor.value && (
          <IconButton
            type="button"
            variant="plain"
            label={labels.pause}
            disabled={pending || editor.pending}
            onClick={() => void editor.run("pause")}
          >
            <PauseIcon aria-hidden="true" />
          </IconButton>
        )}
        {editor.paused !== null && !editor.value && (
          <>
            <span className="text-xs text-muted-foreground">{labels.paused}</span>
            <IconButton
              type="button"
              variant="plain"
              label={labels.stop}
              disabled={pending || editor.pending}
              onClick={editor.discard}
            >
              <SquareIcon aria-hidden="true" />
            </IconButton>
          </>
        )}
        <IconButton
          type="button"
          variant="primary"
          label={editor.value ? labels.stop : editor.paused !== null ? labels.resume : labels.start}
          disabled={pending || editor.pending || editor.missingTask}
          onClick={() => void editor.run(running ? "stop" : "start")}
          className="ms-auto size-11 min-h-11 shrink-0 rounded-full p-0 md:size-11 md:min-h-11 [&_svg]:size-4"
        >
          {editor.value ? (
            <SquareIcon className="fill-current" aria-hidden="true" />
          ) : (
            <PlayIcon className="ms-0.5 fill-current" aria-hidden="true" />
          )}
        </IconButton>
        <span
          role="timer"
          aria-label={labels.elapsed}
          className="shrink-0 border-s border-border ps-1 font-mono text-xs whitespace-nowrap tabular-nums @min-[32rem]/entry:px-3 @min-[32rem]/entry:text-sm"
        >
          {clock}
        </span>
      </EntryEditorFields>
      <ConnectTimeTrackingExtension labels={labels} />
    </form>
  );
}
