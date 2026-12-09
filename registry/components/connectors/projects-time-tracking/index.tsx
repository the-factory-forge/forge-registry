"use client";

import { useId, useRef, useState } from "react";

import { Button } from "@/components/buttons";
import type {
  ProjectTimeChoice,
  ProjectTimeDeletionClient,
  ProjectTimeDeletionDetails,
} from "@/components/connectors/projects-time-tracking/types";
import { NativeSelect } from "@/components/native-select";
import { inputClass } from "@/components/plugins/customers/ui";
import { projectLabels } from "@/components/plugins/projects/labels";
import type { ProjectDeleteControlProps } from "@/components/plugins/projects/types";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { ErrorBadge, LoadingBadge } from "@/components/status";

export type {
  ProjectTimeChoice,
  ProjectTimeDeletionClient,
  ProjectTimeDeletionDetails,
  ProjectTimeDeletionResult,
} from "@/components/connectors/projects-time-tracking/types";

const timeLabels = {
  loading: "Checking linked time entries…",
  loadError: "Couldn’t check linked time entries.",
  retry: "Retry",
  linked: (count: number) => `${count} linked time ${count === 1 ? "entry" : "entries"}`,
  forbidden: "You don’t have permission to delete this project or manage its linked time.",
  transfer: "Transfer to another project",
  noTargets: "No eligible projects are available for transfer.",
  destination: "Destination project",
  select: "Select a project",
  deleteEntries: "Permanently delete linked time entries",
  confirmTransfer: "Transfer time and delete project",
  confirmDeleteEntries: "Delete project and time entries",
  changed: "Linked time changed. Review the updated details and confirm again.",
  invalidTarget: "Choose another destination for the linked time.",
};

export interface ProjectTimeDeleteButtonProps extends Omit<ProjectDeleteControlProps, "project"> {
  project: Pick<ProjectDeleteControlProps["project"], "id" | "name">;
  client: ProjectTimeDeletionClient;
  labels?: Partial<typeof projectLabels & typeof timeLabels>;
}

export function ProjectTimeDeleteButton(props: ProjectTimeDeleteButtonProps) {
  return <DeleteButton key={props.project.id} {...props} />;
}

function DeleteButton({
  project,
  client,
  scope,
  disabled,
  returnFocus,
  labels: overrides,
}: ProjectTimeDeleteButtonProps) {
  const labels = { ...projectLabels, ...timeLabels, ...overrides };
  const fieldId = `factory-project-time-${useId()}`;
  const latest = useRef(0);
  const [state, setState] = useState<{
    loading: boolean;
    details?: ProjectTimeDeletionDetails | null;
    failed?: boolean;
  }>({ loading: false });
  const [action, setAction] = useState<ProjectTimeChoice["action"]>();
  const [targetId, setTargetId] = useState("");
  const [message, setMessage] = useState<string>();
  const count = state.details?.count ?? 0;
  const choice: ProjectTimeChoice | undefined =
    count && action === "delete"
      ? { action, count }
      : count && action === "transfer" && state.details?.targets.some(({ id }) => id === targetId)
        ? { action, count, targetId }
        : undefined;

  async function load() {
    const request = ++latest.current;
    setState((previous) => ({ ...previous, loading: true, failed: false }));
    try {
      const details = await client.details(project.id);
      if (request === latest.current) setState({ loading: false, details });
    } catch {
      if (request === latest.current)
        setState((previous) => ({ ...previous, loading: false, failed: true }));
    }
  }

  const deletion = useRecordDeletion({
    items: [project],
    scope: JSON.stringify([project.id, scope]),
    getName: (item) => item.name,
    label: labels.deleteProject,
    labels: {
      ...labels,
      actionError: message ?? labels.actionError,
      confirmDelete:
        choice?.action === "transfer"
          ? labels.confirmTransfer
          : choice?.action === "delete"
            ? labels.confirmDeleteEntries
            : labels.confirmDelete,
    },
    disabled,
    returnFocus,
    confirmDisabled:
      state.loading || state.failed || !state.details?.canManage || (count > 0 && !choice),
    async onDelete(id) {
      setMessage(undefined);
      const outcome = await client.remove(id, choice);
      if (outcome === "deleted") return;
      setMessage(
        outcome === "changed"
          ? labels.changed
          : outcome === "invalid-target"
            ? labels.invalidTarget
            : labels.forbidden,
      );
      await load();
      throw new Error(outcome);
    },
    confirmationContent: (pending) => (
      <>
        {state.loading && <LoadingBadge label={labels.loading} />}
        {state.failed && (
          <div className="flex flex-wrap items-center gap-2">
            <ErrorBadge>{labels.loadError}</ErrorBadge>
            <Button onClick={() => void load()}>{labels.retry}</Button>
          </div>
        )}
        {state.details === null || state.details?.canManage === false ? (
          <p className="text-sm text-muted-foreground">{labels.forbidden}</p>
        ) : state.details && count > 0 ? (
          <fieldset className="grid min-w-0 gap-3 text-sm" disabled={pending}>
            <legend className="mb-2 font-semibold">{labels.linked(count)}</legend>
            {state.details.targets.length ? (
              <label className="flex min-h-8 items-center gap-2">
                <input
                  type="radio"
                  name={fieldId}
                  checked={action === "transfer"}
                  onChange={() => setAction("transfer")}
                />
                {labels.transfer}
              </label>
            ) : (
              <p className="text-muted-foreground">{labels.noTargets}</p>
            )}
            {action === "transfer" && state.details.targets.length > 0 && (
              <NativeSelect
                aria-label={labels.destination}
                className={inputClass}
                value={choice?.action === "transfer" ? targetId : ""}
                onChange={(event) => setTargetId(event.target.value)}
              >
                <option value="" disabled>
                  {labels.select}
                </option>
                {state.details.targets.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            )}
            <label className="flex min-h-8 items-center gap-2 text-destructive">
              <input
                type="radio"
                name={fieldId}
                checked={action === "delete"}
                onChange={() => setAction("delete")}
              />
              {labels.deleteEntries}
            </label>
          </fieldset>
        ) : null}
      </>
    ),
  });

  return (
    <>
      <RecordDeleteButton
        label={labels.deleteProject}
        disabled={disabled || deletion.pending}
        onClick={(event) => {
          setState({ loading: true });
          setAction(undefined);
          setTargetId("");
          setMessage(undefined);
          deletion.open(project.id, event.currentTarget);
          void load();
        }}
      />
      {deletion.dialog}
    </>
  );
}
