import type { ComponentType, ReactNode, RefObject } from "react";

import type { LinkProps } from "@/components/link";
import type { Customer } from "@/components/plugins/customers";
import type { ProjectsLabels } from "@/components/plugins/projects/labels";
import type { TableStatusFilterProps } from "@/components/table-status-filter";
import type { TableSort, TableSortProps } from "@/components/utils/table-sort-state";

export const projectStatuses = ["draft", "pending", "done", "canceled"] as const;
export type ProjectStatus = (typeof projectStatuses)[number];
export type ProjectSection = "details" | "drive";

export interface Project {
  id: string;
  name: string;
  ownerId: Customer["id"];
  status: ProjectStatus;
  description?: string | null;
  posterImage?: string | null;
  assigneeId?: string | null;
}

export interface ProjectFormValues {
  name: string;
  status: ProjectStatus;
  description: string;
}

export interface ProjectAssignee {
  id: string;
  name: string;
  email?: string | null;
  image?: string | null;
}

export interface ProjectsAppearanceProps {
  className?: string;
  labels?: Partial<ProjectsLabels>;
  linkComponent?: ComponentType<LinkProps>;
}

export const PROJECT_SORT_FIELDS = ["name", "owner", "assignee", "status"] as const;
export type ProjectSortField = (typeof PROJECT_SORT_FIELDS)[number];
export const projectDefaultSort = {
  field: "name",
  direction: "asc",
} as const satisfies TableSort<ProjectSortField>;

export interface ProjectDeleteControlProps {
  project: Project;
  scope?: string;
  disabled?: boolean;
  returnFocus?: RefObject<HTMLElement | null>;
}

export interface ProjectsListProps
  extends
    TableSortProps<ProjectSortField>,
    ProjectsAppearanceProps,
    TableStatusFilterProps<ProjectStatus> {
  projects: readonly Project[];
  customers: readonly Customer[];
  assignees?: readonly ProjectAssignee[];
  customerId?: Customer["id"];
  search: string;
  onSearchChange: (search: string) => void;
  loading?: boolean;
  error?: string;
  createHref?: string;
  getProjectHref: (project: Project) => string;
  getCustomerHref?: (customer: Customer) => string;
  onDelete?: (projectId: string) => Promise<void>;
  deleteControl?: ComponentType<ProjectDeleteControlProps>;
  onStatusChange?: (projectId: string, status: ProjectStatus) => Promise<void>;
}

export type ProjectsPageProps = ProjectsListProps;

export interface ProjectDetailPageProps extends ProjectsAppearanceProps {
  project: Project;
  section?: ProjectSection;
  backHref?: string;
  sectionHrefs: Record<ProjectSection, string>;
  onSave: (values: ProjectFormValues) => Promise<void>;
  onDelete?: (projectId: string) => Promise<void>;
  deleteControl?: ComponentType<ProjectDeleteControlProps>;
  onStatusChange?: (projectId: string, status: ProjectStatus) => Promise<void>;
  driveContent?: ReactNode;
}

export type ProjectDetailPageLoadingProps = Pick<
  ProjectDetailPageProps,
  "className" | "labels" | "linkComponent" | "section" | "backHref" | "sectionHrefs"
> & { project: null };

export interface ProjectNewPageProps extends ProjectsAppearanceProps {
  backHref: string;
  onCreate: (values: ProjectFormValues) => Promise<void>;
}
