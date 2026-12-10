"use client";
import { PlayIcon, SquareIcon } from "lucide-react";
import { useState } from "react";

import { IconButton } from "@/components/buttons";
import type { TimeLabels, TimeTrackingProps } from "@/components/plugins/time-tracking";
import { ConnectTimeTrackingExtension } from "@/components/plugins/time-tracking/connect-extension";
import {
  EntryBar,
  ProjectPicker,
  EntryCategoryPicker,
  BillableButton,
  isEntryBillable,
  type TimeProject,
} from "@/components/plugins/time-tracking/entry-bar";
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
}: {
  running: TimeEntry | null;
  projects: readonly TimeProject[];
  categories: NonNullable<TimeTrackingProps["categories"]>;
  now: number;
  labels: TimeLabels;
  pending: boolean;
  onTimer: NonNullable<TimeTrackingProps["onTimer"]>;
}) {
  const [projectId, setProjectId] = useState(running?.projectId ?? "");
  const [taskName, setTaskName] = useState(running?.taskName ?? "");
  const [categoryId, setCategoryId] = useState(running?.categoryId ?? null);
  const [requestedBillable, setBillable] = useState(running ? !!running.billable : true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const stopping = !!running && projectId === running.projectId;
  const label = stopping ? labels.stop : running ? labels.switch : labels.start;
  const selected = projects.find((p) => p.id === projectId) ?? null;
  const billable = isEntryBillable(selected, requestedBillable, running);
  const seconds = running ? Math.max(0, Math.floor((now - running.start) / 1000)) : 0;
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <form
      aria-label={labels.title}
      className="flex min-w-0 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        if (!projectId) {
          setPickerOpen(true);
          return;
        }
        void onTimer(stopping ? null : projectId, running ? entryVersion(running) : null, {
          taskName: taskName.trim(),
          billable,
          categoryId,
        });
      }}
    >
      <EntryBar labels={labels} pending={pending} taskName={taskName} onTaskChange={setTaskName}>
        <div className="flex min-w-0 grow items-center gap-1">
          <ProjectPicker
            projects={projects}
            selected={selected}
            className="@max-[22rem]/entry:gap-1 @max-[22rem]/entry:px-1.5 @max-[20rem]/entry:gap-0.5 @max-[20rem]/entry:px-1 @max-[20rem]/entry:[&>span[aria-hidden]]:hidden"
            open={pickerOpen}
            onOpen={setPickerOpen}
            labels={labels}
            disabled={pending}
            onSelect={(project) => {
              if (project.id === projectId) return;
              setProjectId(project.id);
              if (running && project.id === running.projectId) {
                setTaskName(running.taskName ?? "");
                setBillable(!!running.billable);
                setCategoryId(running.categoryId ?? null);
              } else if (stopping) {
                if (taskName === (running.taskName ?? "")) setTaskName("");
                setBillable(true);
              }
            }}
          />
          <EntryCategoryPicker
            categories={categories}
            value={categoryId}
            onChange={setCategoryId}
            disabled={pending}
            labels={labels}
          />
          <BillableButton
            value={billable}
            className="@max-[32rem]/entry:w-9 @max-[32rem]/entry:[&_svg]:size-4"
            onChange={setBillable}
            disabled={pending || selected?.allowBillable === false}
            labels={labels}
          />
          <IconButton
            type="submit"
            variant="primary"
            label={label}
            disabled={pending}
            className="ms-auto size-11 min-h-11 shrink-0 rounded-full p-0 md:size-11 md:min-h-11 [&_svg]:size-4"
          >
            {stopping ? (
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
        </div>
      </EntryBar>
      <ConnectTimeTrackingExtension labels={labels} />
    </form>
  );
}
