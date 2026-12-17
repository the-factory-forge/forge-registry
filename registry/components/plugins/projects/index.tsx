"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { ActionToastProvider } from "@/components/action-toast";
import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { ChildHeader } from "@/components/layouts/child-header";
import { Link } from "@/components/link";
import {
  LoadingBadge,
  LoadingSkeleton,
  useLoadingActivity,
  LoadingTableRows,
} from "@/components/loading-indicator";
import { cardClass, iconButtonClass, primaryButtonClass } from "@/components/plugins/customers/ui";
import { customerDisplayName } from "@/components/plugins/customers/utils";
import { projectLabels, projectStatusLabel } from "@/components/plugins/projects/labels";
import { ProjectForm } from "@/components/plugins/projects/project-form";
import {
  PROJECT_SORT_FIELDS,
  projectDefaultSort,
  type ProjectSortField,
} from "@/components/plugins/projects/types";
import type {
  ProjectDetailPageLoadingProps,
  ProjectDetailPageProps,
  ProjectStatus,
  ProjectNewPageProps,
  ProjectsListProps,
  ProjectsPageProps,
} from "@/components/plugins/projects/types";
import {
  ProjectAvatar,
  ProjectStatusBadge,
  getProjectStatusOptions,
} from "@/components/plugins/projects/ui";
import { projectFormValues } from "@/components/plugins/projects/utils";
import {
  RecordActionsMenu,
  RecordDeleteButton,
  useRecordDeletion,
} from "@/components/record-deletion";
import { ErrorBadge } from "@/components/status";
import { TableSearch } from "@/components/table-search";
import {
  TableBulkDelete,
  TableSelectionCheckbox,
  useTableSelection,
} from "@/components/table-selection";
import { TableSortHeader, useTableSort } from "@/components/table-sort";
import { TableStatusFilter, useTableStatusFilter } from "@/components/table-status-filter";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";
import { sortTableRows } from "@/components/utils/table-sort-state";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableActionsClass,
  tableCellClass,
  tableClass,
  tablePanelClass,
  tablePageClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

export type {
  Project,
  ProjectStatus,
  ProjectSection,
  ProjectFormValues,
  ProjectAssignee,
  ProjectsAppearanceProps,
  ProjectsListProps,
  ProjectsPageProps,
  ProjectDetailPageLoadingProps,
  ProjectDetailPageProps,
  ProjectNewPageProps,
  ProjectDeleteControlProps,
} from "@/components/plugins/projects/types";
export type { ProjectsLabels } from "@/components/plugins/projects/labels";

const pageClass = cn(tablePageClass, "min-w-0 text-foreground");

function ProjectsListContent({
  projects: suppliedProjects,
  customers,
  assignees,
  customerId,
  search,
  onSearchChange,
  loading,
  error: loadError,
  createHref,
  getProjectHref,
  getCustomerHref,
  onDelete: deleteProject,
  deleteControl: DeleteControl,
  onStatusChange,
  labels: overrides,
  linkComponent: ProjectLink = Link,
  className,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  ...sortProps
}: ProjectsListProps) {
  const statusFilter = useTableStatusFilter({
    statusFilter: controlledStatus,
    onStatusFilterChange,
  });
  const { status } = statusFilter;
  useLoadingActivity(!!loading);
  const labels = useMemo(() => ({ ...projectLabels, ...overrides }), [overrides]);
  const description = customerId === undefined ? labels.description : labels.customerDescription;
  const order = useTableSort<ProjectSortField>(
    sortProps,
    projectDefaultSort,
    (field) => field !== "owner" || customerId === undefined,
    {
      owner: "projects",
      key: customerId === undefined ? "projects" : "customer-projects",
      fields: PROJECT_SORT_FIELDS,
    },
  );
  const optimistic = useOptimisticAction(suppliedProjects);
  const projects = optimistic.value;
  const error = loadError || (optimistic.error ? labels.actionError : undefined);
  const root = useRef<HTMLElement>(null);
  const visibleProjects = useMemo(
    () =>
      projects.filter(
        (project) =>
          (customerId === undefined || project.ownerId === customerId) &&
          (!status || project.status === status),
      ),
    [projects, customerId, status],
  );
  const scope = JSON.stringify([customerId, search, status]);
  const onDelete = DeleteControl ? undefined : deleteProject;
  const deletion = useRecordDeletion({
    items: visibleProjects,
    scope,
    getName: (project) => project.name,
    onDelete,
    label: labels.deleteProject,
    labels,
    disabled: loading || !!loadError || optimistic.pending,
    returnFocus: root,
  });
  const selectable = onDelete ? deletion.items : [];
  const selection = useTableSelection(selectable, scope);
  const selectionDisabled =
    loading || !!loadError || optimistic.pending || deletion.pending || selection.pending;
  const owners = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer])),
    [customers],
  );
  const assigned = useMemo(
    () => new Map(assignees?.map((assignee) => [assignee.id, assignee])),
    [assignees],
  );
  const sortedProjects = useMemo(
    () =>
      sortTableRows(
        deletion.items,
        order.value ?? order.defaultSort,
        (project, field) => {
          switch (field) {
            case "name":
              return project.name;
            case "owner": {
              const owner = owners.get(project.ownerId);
              return owner && customerDisplayName(owner);
            }
            case "assignee":
              return project.assigneeId && assigned.get(project.assigneeId)?.name;
            case "status":
              return projectStatusLabel(labels, project.status);
          }
        },
        (project) => project.id,
      ),
    [deletion.items, order.value, order.defaultSort, owners, assigned, labels],
  );
  return (
    <section
      ref={root}
      tabIndex={-1}
      aria-label={labels.title}
      className={cn(
        tablePanelClass,
        "min-w-0 space-y-5 focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="font-semibold">{labels.title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          <TableSearch
            value={search}
            onValueChange={onSearchChange}
            label={labels.search}
            placeholder={labels.searchPlaceholder}
            clearLabel={labels.clearSearch}
          />
          <TableStatusFilter
            {...statusFilter}
            label={labels.filterByStatus}
            allLabel={labels.allStatuses}
            options={getProjectStatusOptions(labels)}
          />
          {createHref && (
            <ProjectLink href={createHref} className={primaryButtonClass}>
              <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
              {labels.create}
            </ProjectLink>
          )}
        </div>
      </header>
      <div className="overflow-x-auto">
        <DataTable
          className={tableClass}
          aria-busy={loading}
          data={sortedProjects}
          getRowId={(project) => project.id}
          columns={[
            tableColumn(
              "select",
              onDelete && (
                <th scope="col" className="w-10 p-2">
                  <TableSelectionCheckbox
                    label={labels.selectAllRows}
                    checked={selection.all}
                    mixed={selection.mixed}
                    onChange={selection.toggleAll}
                    disabled={selectionDisabled || !selectable.length}
                  />
                </th>
              ),
            ),
            tableColumn("name", <TableSortHeader {...order} field="name" label={labels.name} />),
            tableColumn(
              "owner",
              customerId === undefined && (
                <TableSortHeader {...order} field="owner" label={labels.owner} />
              ),
            ),
            tableColumn(
              "assignee",
              <TableSortHeader {...order} field="assignee" label={labels.assignee} />,
            ),
            tableColumn(
              "status",
              <TableSortHeader {...order} field="status" label={labels.status} />,
            ),
            tableColumn(
              "actions",
              <th scope="col" className={tableActionHeaderClass}>
                <div className="flex items-center justify-end gap-2">
                  <span className="sr-only">{labels.actions}</span>
                  {onDelete && (
                    <TableBulkDelete
                      selection={selection}
                      getName={(project) => project.name}
                      onDelete={(project) => onDelete!(project.id)}
                      labels={labels}
                      disabled={selectionDisabled}
                    />
                  )}
                </div>
              </th>,
            ),
          ]}
          caption={
            loading &&
            deletion.items.length > 0 && (
              <caption className="caption-bottom py-2 text-end">
                <LoadingBadge label={labels.loading} />
              </caption>
            )
          }
          headerRowClassName={tableRowClass}
          bodyClassName="[&_tr:last-child]:border-0"
          afterRows={
            loading && !deletion.items.length && !error ? (
              <LoadingTableRows
                columns={(customerId === undefined ? 5 : 4) + (onDelete ? 1 : 0)}
                label={labels.loading}
              />
            ) : (
              ((error && !loading) || deletion.items.length === 0) && (
                <tr className={tableRowClass}>
                  <td
                    colSpan={(customerId === undefined ? 5 : 4) + (onDelete ? 1 : 0)}
                    className={cn(tableCellClass, "py-10 text-center text-muted-foreground")}
                  >
                    {error && !loading ? (
                      <ErrorBadge>{error}</ErrorBadge>
                    ) : loading ? (
                      <LoadingBadge label={labels.loading} />
                    ) : (
                      <output>{labels.empty}</output>
                    )}
                  </td>
                </tr>
              )
            )
          }
        >
          {(project) => {
            const owner = owners.get(project.ownerId);
            const assignee = project.assigneeId ? assigned.get(project.assigneeId) : undefined;
            return (
              <tr hidden={selection.isDeleting(project.id)} className={tableRowClass}>
                {onDelete && (
                  <td className="w-10 p-2">
                    <TableSelectionCheckbox
                      label={`${labels.selectRow}: ${project.name}`}
                      checked={selection.isSelected(project.id)}
                      mixed={false}
                      onChange={(checked) => selection.toggle(project.id, checked)}
                      disabled={selectionDisabled}
                    />
                  </td>
                )}
                <td className={tableCellClass}>
                  <ProjectLink
                    href={getProjectHref(project)}
                    title={project.name}
                    className="block max-w-lg truncate font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {project.name}
                  </ProjectLink>
                </td>
                {customerId === undefined && (
                  <td className={tableCellClass}>
                    {owner ? (
                      getCustomerHref ? (
                        <ProjectLink
                          href={getCustomerHref(owner)}
                          title={customerDisplayName(owner)}
                          className="block max-w-lg truncate hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {customerDisplayName(owner)}
                        </ProjectLink>
                      ) : (
                        <span
                          className="block max-w-lg truncate"
                          title={customerDisplayName(owner)}
                        >
                          {customerDisplayName(owner)}
                        </span>
                      )
                    ) : (
                      labels.unavailableOwner
                    )}
                  </td>
                )}
                <td className={tableCellClass}>
                  {assignee?.name ??
                    (project.assigneeId ? labels.unavailableAssignee : labels.unassigned)}
                </td>
                <td className={tableCellClass}>
                  <ProjectStatusBadge
                    status={project.status}
                    name={project.name}
                    labels={labels}
                    disabled={selectionDisabled}
                    onChange={
                      onStatusChange
                        ? (status) =>
                            optimistic.run(
                              (rows) =>
                                rows.map((row) =>
                                  row.id === project.id ? { ...row, status } : row,
                                ),
                              () => onStatusChange(project.id, status),
                            )
                        : undefined
                    }
                  />
                </td>
                <td className={tableActionCellClass}>
                  <div className={tableActionsClass}>
                    <IconTooltip label={labels.edit(project.name)}>
                      <ProjectLink
                        href={getProjectHref(project)}
                        aria-label={labels.edit(project.name)}
                        className={iconButtonClass}
                      >
                        <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                      </ProjectLink>
                    </IconTooltip>
                    {DeleteControl && (
                      <DeleteControl
                        project={project}
                        scope={scope}
                        disabled={selectionDisabled}
                        returnFocus={root}
                      />
                    )}
                    {onDelete && (
                      <RecordDeleteButton
                        label={labels.deleteProject}
                        disabled={selectionDisabled}
                        onClick={(event) => deletion.open(project.id, event.currentTarget)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            );
          }}
        </DataTable>
      </div>
      {deletion.dialog}
    </section>
  );
}

export function ProjectsPage({ className, ...props }: ProjectsPageProps) {
  return (
    <div className={cn(pageClass, className)}>
      <h1 className="sr-only">{props.labels?.title ?? projectLabels.title}</h1>
      <ProjectsList {...props} />
    </div>
  );
}

function ProjectDetailPageContent(props: ProjectDetailPageProps | ProjectDetailPageLoadingProps) {
  const {
    project: suppliedProject,
    section = "details",
    sectionHrefs,
    labels: overrides,
    linkComponent: ProjectLink = Link,
  } = props;
  const ready = props.project === null ? undefined : props;
  const onDelete = ready?.deleteControl || section !== "details" ? undefined : ready?.onDelete;
  const labels = { ...projectLabels, ...overrides };
  const optimistic = useOptimisticAction(suppliedProject, suppliedProject?.id);
  const project = optimistic.value;
  const [statusUpdate, setStatusUpdate] = useState<{ status: ProjectStatus }>();
  const title = project?.name ?? labels.detailsTitle;
  const deletion = useRecordDeletion({
    items: project ? [project] : [],
    scope: project?.id,
    getName: (item) => item.name,
    onDelete,
    label: labels.deleteProject,
    labels,
    disabled: optimistic.pending,
  });

  return (
    <>
      <ChildHeader
        breadcrumb={
          props.backHref
            ? {
                homeLabel: labels.back,
                homeHref: props.backHref,
                items: [{ label: title, href: "" }],
                linkComponent: ProjectLink,
              }
            : undefined
        }
        title={title}
        leading={
          project ? (
            <ProjectAvatar name={project.name} image={project.posterImage} large />
          ) : (
            <LoadingSkeleton className="size-16 shrink-0 rounded-full" />
          )
        }
        metadata={
          <div className="flex min-h-11 max-w-full items-center gap-2 md:min-h-8">
            {ready && project ? (
              <ProjectStatusBadge
                status={project.status}
                name={project.name}
                labels={labels}
                disabled={optimistic.pending || deletion.pending}
                onChange={async (status) => {
                  await optimistic.run(
                    (row) => row && { ...row, status },
                    () =>
                      ready.onStatusChange
                        ? ready.onStatusChange(project.id, status)
                        : ready.onSave({ ...projectFormValues(project), status }),
                    () => setStatusUpdate({ status }),
                  );
                }}
              />
            ) : (
              <LoadingBadge label={labels.loading} />
            )}
            {project && onDelete && (
              <RecordActionsMenu
                label={labels.actions}
                deleteLabel={labels.deleteProject}
                disabled={optimistic.pending || deletion.pending}
                onDelete={(trigger) => deletion.open(project.id, trigger)}
              />
            )}
          </div>
        }
      />
      {deletion.dialog}
      <Tabs
        label={labels.sections}
        value={section}
        linkComponent={ProjectLink}
        items={(["details", "drive"] as const).map((value) => ({
          value,
          label: labels[value],
          href: sectionHrefs[value],
        }))}
      />
      {section === "details" ? (
        ready && project ? (
          <ProjectForm
            key={project.id}
            project={project}
            statusUpdate={statusUpdate}
            labels={labels}
            onSubmit={(values) =>
              optimistic.run(
                (row) => row && { ...row, ...values },
                () => ready.onSave(values),
              )
            }
            disabled={optimistic.pending || deletion.pending}
            deleteControl={ready.deleteControl}
          />
        ) : (
          <ProjectForm project={null} labels={labels} />
        )
      ) : (
        ready?.driveContent
      )}
    </>
  );
}

export function ProjectNewPage({
  backHref,
  onCreate,
  className,
  labels: overrides,
  linkComponent: ProjectLink = Link,
}: ProjectNewPageProps) {
  const labels = { ...projectLabels, ...overrides };
  return (
    <div className={cn(pageClass, className)}>
      <header className={cn(cardClass, "space-y-1.5")}>
        <PageBreadcrumb
          backLink={
            <BreadcrumbLink linkComponent={ProjectLink} href={backHref}>
              {labels.back}
            </BreadcrumbLink>
          }
        >
          <h1 className="font-semibold">{labels.newTitle}</h1>
        </PageBreadcrumb>
        <p className="text-sm text-muted-foreground">{labels.newDescription}</p>
      </header>
      <ProjectForm labels={labels} onSubmit={onCreate} />
    </div>
  );
}

export function ProjectsList(props: ProjectsListProps) {
  return (
    <ActionToastProvider>
      <ProjectsListContent {...props} />
    </ActionToastProvider>
  );
}

export function ProjectDetailPage(props: ProjectDetailPageProps | ProjectDetailPageLoadingProps) {
  const { className } = props;
  useLoadingActivity(props.project === null);
  return (
    <ActionToastProvider>
      <div className={cn(pageClass, className)}>
        <ProjectDetailPageContent key={props.project?.id} {...props} />
      </div>
    </ActionToastProvider>
  );
}
