import type { ProjectStatus } from "@/components/plugins/projects/types";
import { tableSelectionLabels } from "@/components/utils/table-selection-labels";

export const projectLabels = {
  ...tableSelectionLabels,
  clearSearch: "Clear search",
  title: "Projects",
  description: "",
  customerDescription: "",
  create: "Create",
  newTitle: "New project",
  newDescription: "Add the project name, status, and description.",
  detailsTitle: "Project details",
  detailsDescription: "Update the name, status, and description for this project.",
  back: "Projects",
  sections: "Project sections",
  details: "Details",
  drive: "Documents",
  name: "Name",
  filterByStatus: "Filter by status",
  allStatuses: "All statuses",
  status: "Status",
  changeStatus: (name: string) => `Change status of ${name}`,
  projectDescription: "Description",
  owner: "Owner",
  assignee: "Assignee",
  actions: "Actions",
  draft: "Draft",
  pendingStatus: "Pending",
  done: "Done",
  canceled: "Canceled",
  search: "Search projects",
  searchPlaceholder: "Search projects…",
  loading: "Loading projects…",
  empty: "No projects found.",
  edit: (name: string) => `Edit ${name}`,
  unavailableOwner: "Unavailable customer",
  unavailableAssignee: "Unavailable assignee",
  unassigned: "Unassigned",
  nameRequired: "Enter a project name.",
  descriptionInvalid: "Keep the description within 5,000 characters.",
  statusInvalid: "Choose a project status.",
  save: "Save changes",
  pending: "Please wait…",
  saved: "Project updated.",
  created: "Project created.",
  actionError: "The action failed. Please try again.",
  deleteProject: "Delete project",
  deleteDescription: (name: string) => `Delete ${name}? This action cannot be undone.`,
  cancel: "Cancel",
  close: "Close",
  confirmDelete: "Delete",
  deleted: "Project deleted.",
};

export type ProjectsLabels = Omit<
  typeof projectLabels,
  "filterByStatus" | "allStatuses" | "close"
> & {
  filterByStatus?: string;
  allStatuses?: string;
  close?: string;
};

export function projectStatusLabel(labels: ProjectsLabels, status: ProjectStatus) {
  return status === "pending" ? labels.pendingStatus : labels[status];
}
