import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/buttons";
import { WorkflowSteps } from "@/components/workflow-steps";
import { LivePreview } from "@/showroom/live-preview";
import { SectionedEditor } from "@/showroom/reports/sectioned-editor";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

function WorkflowStepsPreview() {
  const [notes, setNotes] = useState("Hand over the project files and review the open tasks.");
  const [openStepIds, setOpenStepIds] = useState(["brief"]);
  const hasNotes = !!notes.trim();
  return (
    <ShowroomPreview>
      <ShowroomIntro title="Workflow Steps" headingId="factory-workflow-steps-heading">
        Prepare a handover and review the notes.
      </ShowroomIntro>
      <LivePreview
        labelledBy="factory-workflow-steps-heading"
        title="Workflow Steps"
        item="@forge/workflow-steps"
      >
        <div className="p-4 sm:p-6">
          <WorkflowSteps
            openStepIds={openStepIds}
            onOpenStepIdsChange={setOpenStepIds}
            steps={[
              {
                id: "brief",
                title: "Brief",
                status: hasNotes ? "Draft" : "Empty",
                content: (advance) => (
                  <div className="space-y-3">
                    <SectionedEditor
                      locale="en"
                      field={{
                        id: "factory-workflow-brief",
                        label: "Handover notes",
                        value: notes,
                        onChange: setNotes,
                        readOnly: false,
                        disabled: false,
                      }}
                    />
                    <Button onClick={advance}>Continue</Button>
                  </div>
                ),
              },
              {
                id: "review",
                title: "Review",
                status: hasNotes ? "Ready to review" : "Awaiting notes",
                content: (
                  <p className="text-sm wrap-anywhere whitespace-pre-wrap">
                    {hasNotes ? notes : "No handover notes yet."}
                  </p>
                ),
              },
            ]}
          />
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/workflow-steps")({
  head: () =>
    showroomHead({
      title: "Workflow Steps",
      description:
        "An expandable sequence of steps that keeps form input when moving between steps.",
      path: "/workflow-steps",
    }),
  component: WorkflowStepsPreview,
});
