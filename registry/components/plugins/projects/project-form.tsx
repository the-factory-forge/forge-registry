"use client";
import { useId, useState, type ComponentType, type FormEvent } from "react";

import { ActionToastProvider } from "@/components/action-toast";
import { Button } from "@/components/buttons";
import { NativeSelect } from "@/components/native-select";
import {
  cardClass,
  Feedback,
  inputClass,
  useCustomerAction,
} from "@/components/plugins/customers/ui";
import { projectStatusLabel, type ProjectsLabels } from "@/components/plugins/projects/labels";
import type {
  Project,
  ProjectFormValues,
  ProjectDeleteControlProps,
} from "@/components/plugins/projects/types";
import {
  projectFormValues,
  projectStatuses,
  validateProject,
} from "@/components/plugins/projects/utils";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { editorActionsClass, useEditorValidation } from "@/components/utils/editor-form";

export interface ProjectFormProps {
  className?: string;
  disabled?: boolean;
  statusUpdate?: { status: ProjectFormValues["status"] };
  project?: Project;
  labels: ProjectsLabels;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  deleteControl?: ComponentType<ProjectDeleteControlProps>;
}

type ProjectFormLoadingProps = Pick<ProjectFormProps, "labels" | "className"> & {
  project: null;
  onSubmit?: never;
  onDelete?: never;
  deleteControl?: never;
  disabled?: never;
  statusUpdate?: never;
};

function ProjectFormContent({
  project,
  labels,
  onSubmit,
  onDelete: deleteProject,
  deleteControl: DeleteControl,
  className,
  disabled,
  statusUpdate,
}: ProjectFormProps | ProjectFormLoadingProps) {
  const id = `factory-project-form-${useId()}`;
  const [values, setValues] = useState(() => projectFormValues(project ?? undefined));
  const [savedValues, setSavedValues] = useState(values);
  const pristine = !!project && JSON.stringify(values) === JSON.stringify(savedValues);
  const { formRef, issues: errors, setIssues: setErrors, clear } = useEditorValidation();
  const action = useCustomerAction(labels.actionError, project?.id);
  const onDelete = DeleteControl ? undefined : deleteProject;
  const deletion = useRecordDeletion({
    items: project ? [project] : [],
    scope: project?.id,
    getName: (item) => item.name,
    onDelete,
    label: labels.deleteProject,
    labels,
    disabled: disabled || action.pending,
    returnFocus: formRef,
  });
  const loading = project === null;
  const pending = loading || disabled || action.pending || deletion.pending;
  const [previousStatusUpdate, setPreviousStatusUpdate] = useState(statusUpdate);
  if (statusUpdate !== previousStatusUpdate) {
    setPreviousStatusUpdate(statusUpdate);
    if (statusUpdate) {
      setValues((current) => ({ ...current, status: statusUpdate.status }));
      setSavedValues((current) => ({ ...current, status: statusUpdate.status }));
    }
  }

  function change<K extends keyof ProjectFormValues>(name: K, value: ProjectFormValues[K]) {
    setValues((current) => ({ ...current, [name]: value }));
    clear(name);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || pristine || !onSubmit) return;
    const normalized = {
      ...values,
      name: values.name.trim(),
      description: values.description.trim(),
    };
    const nextErrors = validateProject(normalized, labels);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    await action.run(
      () => onSubmit(normalized),
      project ? labels.saved : labels.created,
      () => {
        setValues(normalized);
        setSavedValues(normalized);
      },
    );
  }
  function error(name: keyof ProjectFormValues) {
    return errors[name] ? (
      <p
        id={`${id}-${name}-error`}
        role="alert"
        className={name === "name" ? "sr-only" : "text-sm text-destructive"}
      >
        {errors[name]}
      </p>
    ) : null;
  }
  function fieldProps(name: keyof ProjectFormValues) {
    return {
      id: `${id}-${name}`,
      name,
      "aria-invalid": Boolean(errors[name]),
      "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined,
      className: inputClass,
    };
  }
  return (
    <div className={className}>
      <form
        onKeyDownCapture={submitFormOnShortcut}
        ref={formRef}
        tabIndex={-1}
        noValidate
        onSubmit={submit}
        aria-busy={pending}
        className={cn(cardClass, "space-y-5 focus-visible:ring-2 focus-visible:ring-ring")}
      >
        {project !== undefined && (
          <div className="space-y-1.5">
            <h2 className="font-semibold">{labels.detailsTitle}</h2>
            <p className="text-sm text-muted-foreground">{labels.detailsDescription}</p>
          </div>
        )}
        <fieldset disabled={pending} className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor={`${id}-name`} className="block text-sm font-semibold">
              {labels.name} *
            </label>
            <input
              {...fieldProps("name")}
              required
              value={values.name}
              onChange={(event) => change("name", event.target.value)}
            />
            {error("name")}
          </div>
          <div className="space-y-2">
            <label htmlFor={`${id}-status`} className="block text-sm font-semibold">
              {labels.status}
            </label>
            <NativeSelect
              {...fieldProps("status")}
              value={loading ? "" : values.status}
              onChange={(event) => {
                const status = projectStatuses.find((entry) => entry === event.target.value);
                if (status) change("status", status);
              }}
            >
              {!loading &&
                projectStatuses.map((status) => (
                  <option key={status} value={status}>
                    {projectStatusLabel(labels, status)}
                  </option>
                ))}
            </NativeSelect>
            {error("status")}
          </div>
          <div className="space-y-2 md:col-span-2">
            <label htmlFor={`${id}-description`} className="block text-sm font-semibold">
              {labels.projectDescription}
            </label>
            <textarea
              {...fieldProps("description")}
              className={cn(inputClass, "h-auto py-2")}
              rows={3}
              value={values.description}
              onChange={(event) => change("description", event.target.value)}
            />
            {error("description")}
          </div>
        </fieldset>
        <Feedback feedback={action.feedback} />
        {!loading && (
          <div className={editorActionsClass}>
            {project && DeleteControl && (
              <DeleteControl project={project} disabled={pending} returnFocus={formRef} />
            )}
            {project && onDelete && (
              <RecordDeleteButton
                label={labels.deleteProject}
                disabled={pending}
                onClick={(event) => deletion.open(project.id, event.currentTarget)}
              />
            )}
            <Button
              variant="primary"
              type="submit"
              disabled={pending || pristine}
              className="ml-auto"
            >
              {pending ? labels.pending : project ? labels.save : labels.create}
            </Button>
          </div>
        )}
        {deletion.dialog}
      </form>
    </div>
  );
}

export function ProjectForm(props: ProjectFormProps | ProjectFormLoadingProps) {
  return (
    <ActionToastProvider>
      <ProjectFormContent {...props} />
    </ActionToastProvider>
  );
}
