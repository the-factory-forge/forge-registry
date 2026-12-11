"use client";

import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { NativeSelect } from "@/components/native-select";
import { customerDisplayName } from "@/components/plugins/customers/utils";
import {
  ProjectDetailPage,
  ProjectNewPage,
  ProjectsList,
  ProjectsPage,
  type Project,
  type ProjectStatus,
} from "@/components/plugins/projects";
import { PROJECT_SORT_FIELDS } from "@/components/plugins/projects/types";
import { projectStatuses } from "@/components/plugins/projects/utils";
import { EmbeddedDrivePreview } from "@/showroom/drive/drive-preview";
import { ProjectDocumentsPreview } from "@/showroom/drive/project-documents-preview";
import { useDriveTranscriptionPreview } from "@/showroom/drive/transcription-preview";
import { previewAssignees, usePluginsPreview } from "@/showroom/plugins-preview";
import {
  useShowroomTablePage,
  useShowroomTableSort,
  useShowroomTableStatus,
} from "@/showroom/routing";
import { ShowroomLink as Link, useShowroomParams } from "@/showroom/routing";

const embeddedProjectFields = PROJECT_SORT_FIELDS.filter((field) => field !== "owner");
function useProjectList(customerId?: string) {
  const statusFilter = useShowroomTableStatus("projects", projectStatuses);
  const order = useShowroomTableSort(
    "projects",
    customerId ? embeddedProjectFields : PROJECT_SORT_FIELDS,
  );
  const state = usePluginsPreview();
  const { locale } = useShowroomParams();
  const { search, setSearch } = useShowroomTablePage("projects");
  const query = search.trim().toLowerCase();
  const base = `/${locale}/projects`;
  const context = customerId ? `?customerId=${encodeURIComponent(customerId)}` : "";
  return {
    ...order,
    ...statusFilter,
    projects: state.projects.filter((project) =>
      [
        project.name,
        project.description,
        state.customers.find((customer) => customer.id === project.ownerId)?.companyName,
        state.customers.find((customer) => customer.id === project.ownerId)?.name,
      ].some((text) => text?.toLowerCase().includes(query)),
    ),
    customers: state.customers,
    assignees: previewAssignees,
    customerId,
    search,
    onSearchChange: setSearch,
    loading: state.directoryState === "loading",
    error: state.directoryState === "error" ? "Unable to load projects. Try again." : undefined,
    createHref: state.showActions ? `${base}/new${context}` : undefined,
    getProjectHref: (project: Project) => `${base}/${encodeURIComponent(project.id)}${context}`,
    getCustomerHref: (customer: { id: string }) =>
      `/${locale}/customers/${encodeURIComponent(customer.id)}`,
    onStatusChange: state.showActions
      ? async (id: string, status: ProjectStatus) => {
          await state.beforeAction();
          state.setProjects((current) =>
            current.map((project) => (project.id === id ? { ...project, status } : project)),
          );
        }
      : undefined,
    onDelete: state.showActions
      ? async (id: string) => {
          await state.beforeAction();
          state.driveMock.assertEmpty({ type: "project", id });
          state.setProjects((current) => current.filter((project) => project.id !== id));
        }
      : undefined,
    linkComponent: Link,
  };
}

export function CustomerProjectsPreview({ customerId }: { customerId: string }) {
  const props = useProjectList(customerId);
  return <ProjectsList {...props} />;
}

export function ProjectsPreview() {
  const state = usePluginsPreview();
  const renderFileContent = useDriveTranscriptionPreview({
    driveClient: state.driveClient,
    readOnly: !state.showActions,
    fail: state.failActions,
  });
  const params = useShowroomParams();
  const query = useSearch({ strict: false });
  const navigate = useNavigate();
  const listProps = useProjectList();
  const [projectId, tab] = params.segments ?? [];
  const [newCustomerId, setNewCustomerId] = useState("");
  const project = state.projects.find((entry) => entry.id === projectId);
  const requestedCustomerId = query.customerId;
  const customer = state.customers.find((entry) => entry.id === requestedCustomerId);
  const fromCustomer = Boolean(
    customer && (projectId === "new" || project?.ownerId === customer.id),
  );
  const base = `/${params.locale}/projects`;
  const customerBase = `/${params.locale}/customers`;
  const context = fromCustomer && customer ? `?customerId=${encodeURIComponent(customer.id)}` : "";
  const backHref = fromCustomer && customer ? `${customerBase}/${customer.id}/projects` : base;
  const appearance = {
    linkComponent: Link,
    labels: { back: fromCustomer ? "Customer projects" : "Projects" },
  };
  async function validateOwner(ownerId: string) {
    await state.beforeAction();
    if (!state.customers.some((entry) => entry.id === ownerId))
      throw new Error("Owner must be an existing customer");
  }

  if (!projectId) return <ProjectsPage className="showroom-page" {...listProps} />;
  if (
    (params.segments?.length ?? 0) > 2 ||
    (projectId === "new"
      ? Boolean(tab)
      : !project || Boolean(tab && tab !== "drive" && tab !== "documents"))
  )
    return (
      <PageBreadcrumb
        backLink={
          <BreadcrumbLink linkComponent={Link} href={base}>
            Back to projects
          </BreadcrumbLink>
        }
      >
        <h1 className="text-xl font-semibold">Project page not found</h1>
      </PageBreadcrumb>
    );
  if (projectId === "new")
    return (
      <>
        {!fromCustomer && (
          <label className="block space-y-2 text-sm">
            <span>Customer for this host example</span>
            <NativeSelect
              value={newCustomerId}
              onChange={(event) => setNewCustomerId(event.target.value)}
            >
              <option value="">Choose a customer</option>
              {state.customers.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {customerDisplayName(entry)}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
        <ProjectNewPage
          className="showroom-page"
          {...appearance}
          backHref={backHref}
          onCreate={async (values) => {
            const ownerId = fromCustomer && customer ? customer.id : newCustomerId;
            await validateOwner(ownerId);
            const id = crypto.randomUUID();
            state.setProjects((current) => [...current, { ...values, id, ownerId }]);

            await navigate({ href: `${base}/${id}${context}` });
          }}
        />
      </>
    );
  if (!project) return null;
  const detailAppearance = {
    ...appearance,
    className: "showroom-page",
    section: tab === "drive" || tab === "documents" ? ("drive" as const) : ("details" as const),
    backHref,
    sectionHrefs: {
      details: `${base}/${project.id}${context}`,
      drive: `${base}/${project.id}/documents${context}`,
    },
  };
  if (state.directoryState === "loading")
    return <ProjectDetailPage {...detailAppearance} project={null} />;
  return (
    <ProjectDetailPage
      {...detailAppearance}
      project={project}
      onStatusChange={listProps.onStatusChange}
      onSave={async (values) => {
        await validateOwner(project.ownerId);
        state.setProjects((current) =>
          current.map((entry) => (entry.id === project.id ? { ...entry, ...values } : entry)),
        );
      }}
      onDelete={
        state.showActions
          ? async (id) => {
              await listProps.onDelete?.(id);
              await navigate({ href: backHref });
            }
          : undefined
      }
      driveContent={
        state.showDrive && tab === "drive" ? (
          <EmbeddedDrivePreview
            scope={{ type: "project", id: project.id }}
            base={`${base}/${project.id}/drive`}
            customerId={fromCustomer ? customer?.id : undefined}
          />
        ) : state.showDrive ? (
          <ProjectDocumentsPreview
            project={project}
            locale={params.locale}
            client={state.driveClient}
            transferUpload={state.driveMock.transfer}
            refreshVersion={state.agentRevision}
            renderFileContent={renderFileContent}
            baseHref={`${base}/${project.id}/documents${context}`}
            manageHref={`${base}/${project.id}/drive${context}`}
          />
        ) : state.showIntegration ? (
          <p>
            Host documents for {project.name}, owned by{" "}
            {customerDisplayName(state.customers.find((entry) => entry.id === project.ownerId)!)}.
          </p>
        ) : undefined
      }
    />
  );
}
