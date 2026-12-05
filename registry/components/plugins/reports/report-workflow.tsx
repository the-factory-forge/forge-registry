"use client";

import { PlusIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/buttons";
import { LoadingSkeleton, useLoadingActivity } from "@/components/loading-indicator";
import { ErrorBadge, LoadingBadge, StatusBadge } from "@/components/status";
import { useMutationAction } from "@/components/utils/use-optimistic-action";
import { WorkflowSteps } from "@/components/workflow-steps";

import { currentReportVersion, type ReportChange, type ReportState } from "./model";

const defaultLabels = {
  title: "Report",
  draft: "Draft",
  versions: "Versions",
  approval: "Approval",
  text: "Report text",
  saveDraft: "Save draft",
  createVersion: "Create version",
  approveVersion: "Approve version",
  continue: "Continue",
  loading: "Loading",
  saving: "Saving",
  retry: "Retry",
  writeError: "Could not save the change. Try again.",
  unsaved: "Unsaved changes",
  saved: "Saved",
  noDraft: "Empty draft",
  noVersions: "No versions yet.",
  noCurrent: "Create a version of the saved draft to review.",
  approved: "Approved",
  awaitingApproval: "Awaiting approval",
  awaitingVersion: "Awaiting version",
  changedDraft: "The saved draft changed while you were editing.",
  savedText: "Latest saved text",
  replaceDraft: "Replace saved draft",
  version: (number: number) => `Version ${number}`,
};

export type ReportWorkflowLabels = typeof defaultLabels;

export interface ReportDraftField {
  id: string;
  label: string;
  value: string;
  readOnly: boolean;
  disabled: boolean;
  onChange: (text: string) => void;
}

export interface ReportWorkflowProps {
  /** Unique to the authorized session and report. */
  scopeKey: string;
  report: ReportState | null;
  onChange?: (change: ReportChange, expectedRevision: number) => Promise<void>;
  canEdit?: boolean;
  canApprove?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  labels?: Partial<ReportWorkflowLabels>;
  renderDraftEditor?: (field: ReportDraftField) => ReactNode;
}

const reportTextClass = "min-w-0 wrap-anywhere whitespace-pre-wrap";

export function ReportWorkflow(props: ReportWorkflowProps) {
  return <ReportEditor key={props.scopeKey} {...props} />;
}

function ReportEditor({
  report,
  onChange,
  canEdit = false,
  canApprove = false,
  loading = report === null,
  error,
  onRetry,
  labels: overrides,
  renderDraftEditor,
}: ReportWorkflowProps) {
  const labels = { ...defaultLabels, ...overrides };
  const textId = `factory-report-text-${useId()}`;
  const [edit, setEdit] = useState<{ text: string; draftRevision: number } | null>(null);
  const mutation = useMutationAction(`${!!report}:${canEdit}:${canApprove}:${!!onChange}`);
  const editable = !!onChange && canEdit;
  const draft = report && editable ? (edit?.text ?? report.draft) : (report?.draft ?? "");
  const dirty = !!report && draft !== report.draft;
  const conflict = dirty && edit?.draftRevision !== report?.draftRevision;
  const current = report && currentReportVersion(report);
  const latest = report?.versions.at(-1);
  const busy = mutation.pending;
  const reading = loading && !error;
  useLoadingActivity(reading || busy);

  function updateDraft(text: string) {
    if (!report || !editable || busy) return;
    setEdit(
      text === report.draft
        ? null
        : { text, draftRevision: edit?.draftRevision ?? report.draftRevision },
    );
  }

  function submit(change: ReportChange, advance?: () => void) {
    if (!report || !onChange || busy) return;
    const allowed = change.type === "approveVersion" ? canApprove : editable;
    if (!allowed) return;
    void mutation.run(
      () => onChange(change, report.revision),
      () => {
        if (change.type === "saveDraft") setEdit(null);
        advance?.();
      },
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="font-serif text-2xl font-semibold">{labels.title}</h1>
        {reading || busy ? <LoadingBadge label={busy ? labels.saving : labels.loading} /> : null}
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <ErrorBadge>{error}</ErrorBadge>
          {onRetry && <Button onClick={onRetry}>{labels.retry}</Button>}
        </div>
      )}
      {mutation.error && <ErrorBadge>{labels.writeError}</ErrorBadge>}
      <WorkflowSteps
        steps={[
          {
            id: "draft",
            title: labels.draft,
            status:
              report &&
              (dirty ? labels.unsaved : report.draft.trim() ? labels.saved : labels.noDraft),
            content: (advance) => (
              <div className="space-y-3" aria-busy={reading}>
                {report && renderDraftEditor ? (
                  renderDraftEditor({
                    id: textId,
                    label: labels.text,
                    value: draft,
                    onChange: updateDraft,
                    readOnly: !editable,
                    disabled: busy,
                  })
                ) : (
                  <>
                    <label htmlFor={textId} className="block text-sm font-medium">
                      {labels.text}
                    </label>
                    <textarea
                      id={textId}
                      className="min-h-32 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-base focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
                      value={draft}
                      readOnly={!editable}
                      disabled={!report || busy}
                      onChange={(event) => updateDraft(event.target.value)}
                    />
                  </>
                )}
                {conflict && report && (
                  <div className="space-y-1">
                    <ErrorBadge>{labels.changedDraft}</ErrorBadge>
                    <p className="text-sm font-medium">{labels.savedText}</p>
                    <p className={reportTextClass}>{report.draft}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {editable && (
                    <Button
                      disabled={!dirty || busy}
                      onClick={() => submit({ type: "saveDraft", text: draft })}
                    >
                      {conflict ? labels.replaceDraft : labels.saveDraft}
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    disabled={!draft.trim() || conflict || busy}
                    onClick={() => {
                      if (dirty) submit({ type: "saveDraft", text: draft }, advance);
                      else advance();
                    }}
                  >
                    {labels.continue}
                  </Button>
                </div>
              </div>
            ),
          },
          {
            id: "versions",
            title: labels.versions,
            status: report && (latest ? labels.version(latest.number) : labels.noVersions),
            content: (advance) => (
              <div className="space-y-3" aria-busy={reading}>
                {report ? (
                  report.versions.length ? (
                    <ul className="space-y-2">
                      {report.versions.toReversed().map((version) => (
                        <li key={version.number}>
                          <details>
                            <summary className="cursor-pointer text-sm font-medium">
                              {labels.version(version.number)}
                              {version.approved && (
                                <StatusBadge className="ms-2" tone="success">
                                  {labels.approved}
                                </StatusBadge>
                              )}
                            </summary>
                            <p className={reportTextClass}>{version.text}</p>
                          </details>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>{labels.noVersions}</p>
                  )
                ) : reading ? (
                  <LoadingSkeleton className="h-5 w-32" />
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {editable && !current && (
                    <Button
                      variant="primary"
                      disabled={!report?.draft.trim() || dirty || busy}
                      onClick={() => submit({ type: "createVersion" }, advance)}
                    >
                      <PlusIcon aria-hidden="true" className="size-4 shrink-0" />
                      {labels.createVersion}
                    </Button>
                  )}
                  {current && (
                    <Button variant="primary" disabled={dirty} onClick={advance}>
                      {labels.continue}
                    </Button>
                  )}
                </div>
              </div>
            ),
          },
          {
            id: "approval",
            title: labels.approval,
            status:
              report &&
              (current
                ? current.approved
                  ? labels.approved
                  : labels.awaitingApproval
                : labels.awaitingVersion),
            content: (
              <div className="space-y-3" aria-busy={reading}>
                {current ? (
                  <>
                    <h3 className="text-sm font-medium">{labels.version(current.number)}</h3>
                    <p className={reportTextClass}>{current.text}</p>
                    {canApprove && onChange && !current.approved && (
                      <Button
                        variant="primary"
                        disabled={dirty || busy}
                        onClick={() => submit({ type: "approveVersion", version: current.number })}
                      >
                        {labels.approveVersion}
                      </Button>
                    )}
                  </>
                ) : report ? (
                  <p>{labels.noCurrent}</p>
                ) : reading ? (
                  <LoadingSkeleton className="h-5 w-32" />
                ) : null}
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
