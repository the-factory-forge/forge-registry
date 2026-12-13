import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/buttons";
import { WorkflowSteps } from "@/components/workflow-steps";
import { LivePreview } from "@/showroom/live-preview";
import { ReportsPreview } from "@/showroom/reports/reports-preview";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

function WorkflowStepsPreview() {
  const { lang } = Route.useSearch();
  const [task, setTask] = useState("");
  return (
    <ShowroomPreview
      controls={
        <div className="flex items-center justify-between gap-2">
          <span>Reports language</span>
          <ShowroomLink href={lang === "fr" ? "/workflow-steps" : "/workflow-steps?lang=fr"}>
            {lang === "fr" ? "English" : "Français"}
          </ShowroomLink>
        </div>
      }
    >
      <ShowroomIntro title="Workflow Steps" headingId="factory-workflow-steps-heading">
        Enter a task name, then review it. Reports uses the same steps to draft, version and approve
        a report.
      </ShowroomIntro>
      <div className="space-y-6">
        <LivePreview
          labelledBy="factory-workflow-steps-heading"
          title="Workflow Steps"
          item="@forge/workflow-steps"
        >
          <div className="p-4 sm:p-6">
            <WorkflowSteps
              steps={[
                {
                  id: "details",
                  title: "Details",
                  status: task.trim() ? "Complete" : "Pending",
                  content: (advance) => (
                    <div className="space-y-3">
                      <label className="grid max-w-md gap-2 text-sm font-medium">
                        <span>
                          Task name <span aria-hidden="true">*</span>
                        </span>
                        <input
                          required
                          className="min-h-10 min-w-0 rounded-lg border border-input bg-background px-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-ring md:text-sm"
                          placeholder="Schedule a meeting"
                          value={task}
                          onChange={(event) => setTask(event.target.value)}
                        />
                      </label>
                      <Button disabled={!task.trim()} onClick={advance}>
                        Continue
                      </Button>
                    </div>
                  ),
                },
                {
                  id: "review",
                  title: "Review",
                  content: (
                    <p className="text-sm wrap-anywhere">
                      {task.trim() || "Enter a task name in Details."}
                    </p>
                  ),
                },
              ]}
            />
          </div>
        </LivePreview>
        <ReportsPreview locale={lang ?? "en"} />
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/workflow-steps")({
  validateSearch: (search: Record<string, unknown>): { lang?: "fr" } => ({
    lang: search.lang === "fr" ? "fr" : undefined,
  }),
  head: () =>
    showroomHead({
      title: "Workflow Steps",
      description:
        "Preview expandable workflow steps and see how Reports uses them for drafts, versions and approvals.",
      path: "/workflow-steps",
    }),
  component: WorkflowStepsPreview,
});
