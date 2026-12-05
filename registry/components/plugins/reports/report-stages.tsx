"use client";

import { WorkflowSteps, type WorkflowStep } from "@/components/workflow-steps";

type ReportStage = Omit<WorkflowStep, "id">;

export interface ReportStagesProps {
  draft: ReportStage;
  versions: ReportStage;
  approval: ReportStage;
}

export function ReportStages({ draft, versions, approval }: ReportStagesProps) {
  return (
    <WorkflowSteps
      steps={[
        { ...draft, id: "draft" },
        { ...versions, id: "versions" },
        { ...approval, id: "approval" },
      ]}
    />
  );
}
