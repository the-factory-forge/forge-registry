# Reports

Install `@forge/reports` to write a plain-text draft, prepare a numbered version and approve the exact text reviewed. All three steps can be reopened. A saved change to the draft requires a new version for approval. Earlier versions retain their text and approval status. Continue saves changed text before opening Versions. Creating a version opens it for review.

```sh
pnpm dlx shadcn@4.24.1 add @forge/reports
```

Existing installs under `@/components/plugins/reports` can install the updated item and switch imports to `@/components/reports`.

## Connect a report

Render `ReportWorkflow` in the host's authorized report page. Give each session and report a distinct `scopeKey`. The `report` prop is the latest authorized `ReportState`. Use `emptyReport()` for a new report and `null` while its first read is pending.

```tsx
import { ReportWorkflow } from "@/components/reports";

<ReportWorkflow
  scopeKey={JSON.stringify([session.id, reportId])}
  report={report}
  canEdit={access.edit}
  canApprove={access.approve}
  onChange={async (change, expectedRevision) => {
    const saved = await client.change(reportId, change, expectedRevision);
    queryClient.setQueryData(["report", session.id, reportId], saved);
  }}
/>;
```

Use the label overrides for the report heading and other interface text. The host supplies report identity, storage and transport. Update the cache entry for the submitting session and report after each write. Show previously authorized data during a refresh within the same scope. On an access or session change, supply only data permitted in the new scope.

Import `reportWriteSchema` and `applyReportChange` from `@/components/reports/model` in the server adapter. Parse the submitted command and revision with `reportWriteSchema`. Authorize its action against the stored report and load the current state. In a transaction, call `applyReportChange(current, change, expectedRevision)`. Persist the result only if the stored revision still matches. A stale write must fail and leave the winning revision intact. Return the saved state to the client. The helper owns the draft, version and approval rules. The host owns concurrency enforcement and the identity of the reviewer when it keeps an audit log. Source installation requires no database migration.

### Customize the writing step

Supply `renderDraftEditor` to display a sectioned editor or host actions in the writing step. The callback receives a `ReportDraftField` with the current text, field ID, label, disabled and read-only state, and an `onChange(text)` callback. Render an associated label, respect both flags, and pass the complete report text on each edit. Reports uses that same text for saving, versioning and approval.

The showroom uses this slot for a section list with content-status dots and an audio-notes disclosure. Recorded notes belong to the preview session. Hosts choose how to store or incorporate them.

## Document-based reports

Use `ReportStages` from `@/components/reports/report-stages` when the host already writes, versions and approves documents. Supply a title, optional status and content for each stage. A content callback receives `advance`, which opens and focuses the next stage after a successful operation. The host keeps its existing document formats, storage and approval rules.

```tsx
<ReportStages
  draft={{ title: "Writing", content: (advance) => <DraftEditor onSaved={advance} /> }}
  versions={{ title: "Documents", content: (advance) => <Versions onContinue={advance} /> }}
  approval={{ title: "Review", content: <Approval /> }}
/>
```

## Workflow Steps on its own

Install `@forge/workflow-steps` to use the same interaction for another task. Pass stable, unique step IDs, titles, optional statuses and content. The first step starts open. Each numbered circle and its status sit in a native summary. The summaries toggle independently, and collapsed content retains its local inputs.

```tsx
import { WorkflowSteps } from "@/components/workflow-steps";

<WorkflowSteps
  steps={[
    {
      id: "details",
      title: "Details",
      status: saved ? "Saved" : "Draft",
      content: (advance) => <DetailsForm onSaved={advance} />,
    },
    { id: "review", title: "Review", content: <Review /> },
  ]}
/>;
```

Call `advance()` after the current step succeeds. It closes the open panels, opens the next one and focuses its heading. Use `openStepIds` and `onOpenStepIdsChange` for controlled expansion. The host supplies each step's contents and eligibility rules.

See both components in the [Workflow Steps showroom](https://registry.the-corner.swiss/workflow-steps).
