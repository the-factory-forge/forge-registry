import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import {
  ErrorBadge,
  LoadingBadge,
  StatusBadge,
  StatusCount,
  StatusDot,
  StatusToggle,
  statusBadgeColors,
} from "@/components/status";
import { StatusPicker } from "@/components/status-picker";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const states = [
  { value: "open", label: "Open", tone: "neutral" },
  { value: "in-progress", label: "In progress", tone: "pending" },
  { value: "done", label: "Done", tone: "success" },
  { value: "canceled", label: "Canceled", tone: "error" },
] as const;

function StatusExample() {
  const [status, setStatus] = useState<(typeof states)[number]["value"]>("open");
  const [published, setPublished] = useState(false);
  return (
    <ShowroomPreview width="narrow">
      <ShowroomIntro title="Status">View a status or choose a new one.</ShowroomIntro>
      <div className="space-y-8">
        <LivePreview title="Status" item="@forge/status">
          <div className="grid min-w-0 gap-4 p-4 sm:px-8">
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Labeled badges</h2>
              <div className="flex flex-wrap gap-2">
                {states.map(({ tone, label }) => (
                  <StatusBadge key={tone} tone={tone} withDot>
                    {label}
                  </StatusBadge>
                ))}
                <ErrorBadge polite>Status unavailable</ErrorBadge>
                <LoadingBadge label="Loading" />
              </div>
            </section>
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Compact indicators</h2>
              <div className="flex flex-wrap items-center gap-6 text-sm font-semibold">
                <span className="inline-flex items-center gap-1">
                  Open tasks <StatusCount count={0} className="-translate-y-1" />
                </span>
                <span className="inline-flex items-center gap-1">
                  Awaiting review <StatusDot tone="pending" className="-translate-y-1" />
                </span>
              </div>
            </section>
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Publication status</h2>
              <StatusToggle
                label="Publication status"
                pressed={published}
                onPressedChange={setPublished}
                className={statusBadgeColors(published ? "success" : "neutral")}
              >
                {published ? "Published" : "Draft"}
              </StatusToggle>
            </section>
          </div>
        </LivePreview>
        <ShowroomItemPreview
          id="factory-status-picker-preview"
          title="Status picker"
          item="@forge/status-picker"
        >
          <div className="flex p-4 sm:px-8">
            <StatusPicker
              label="Project status"
              value={status}
              options={states}
              onChange={setStatus}
            />
          </div>
        </ShowroomItemPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/status")({
  head: () =>
    showroomHead({
      title: "Status",
      description:
        "Explore status badges, counts, progress dots, a status picker and a binary toggle.",
      path: "/status",
    }),
  component: StatusExample,
});
