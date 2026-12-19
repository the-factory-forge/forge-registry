import { getEmployeeRole, type Employee } from "@/components/plugins/employees/schema";
import { tableSelectionLabels } from "@/components/utils/table-selection-labels";

export const employeeLabels = {
  ...tableSelectionLabels,
  clearSearch: "Clear search",
  title: "Employees",
  search: "Search employees",
  noMatches: "No employees match your search.",
  add: "Invite",
  addTitle: "Invite employee",
  name: "Name",
  email: "Email",
  role: "Role",
  employeeFunction: "Function",
  functionUnassigned: "Unassigned",
  functionApprentice: "Apprentice",
  functionJunior: "Junior",
  functionSenior: "Senior",
  save: "Send invitation",
  adding: "Sending…",
  roleUnknown: "Unknown",
  roleCustomer: "Customer",
  roleEmployee: "Employee",
  roleAdmin: "Admin",
  roleUser: "Employee",
  filterByStatus: "Filter by status",
  allStatuses: "All statuses",
  status: "Status",
  website: "Website",
  websiteVisible: "Visible",
  websiteHidden: "Hidden",
  websiteUnknown: "Not provided",
  websiteUpdated: "Website visibility updated.",
  websiteError: "Could not change website visibility. Please try again.",
  active: "Active",
  disabled: "Disabled",
  disable: "Disable access",
  enable: "Enable access",
  loading: "Loading employees…",
  error: "Could not load employees. Please try again.",
  createError:
    "Could not create this employee. Check the details and whether the email is already in use.",
  updateError: "Could not update access. Please try again.",
  empty: "No employees yet.",
  previous: "Previous",
  next: "Next",
  total: "employees",
  actions: "Actions",
  cancel: "Cancel",
  instructions:
    "An email invitation lets the employee choose their own password. The link expires after one hour.",
  close: "Close",
  sendInvitation: "Resend invitation to",
  invitationSent: "Invitation sent.",
  invitationFailed:
    "The account was created, but the invitation could not be sent. Close this window and resend the invitation from the employee list.",
  verified: "Email verified",
  unverified: "Email not verified",
  sendEmail: "Send verification email to",
  emailSent: "Verification email sent.",
  emailUnavailable: "Email delivery is not set up. Contact your site administrator.",
  emailError: "Could not send the email. Please try again.",
  notFound: "Employee not found.",
  edit: "Edit",
  editTitle: "Edit employee",
  details: "Employee details",
  about: "About",
  time: "Time",
  sections: "Employee sections",
  linkedin: "Open LinkedIn profile (opens in a new tab)",
  copyEmail: "Copy email address",
  emailCopied: "Email address copied",
  copyEmailError: "Could not copy the email address. Select and copy it manually.",
  editDescription:
    "Update the employee’s details. Changing their email requires verification again.",
  editError: "Could not save changes. Check the details and whether the email is already in use.",
  saveChanges: "Save",
  updated: "Employee updated.",
  saving: "Saving…",
  delete: "Delete",
  deleteTitle: "Delete employee",
  deleteDescription:
    "Delete {name}? Their account and access will be permanently removed. This cannot be undone.",
  deleteError: "Could not delete this employee. Please try again.",
  deleting: "Deleting…",
  loadingRelatedData: "Loading related data…",
  relatedItems: "Affected items",
  replacement: "Replacement",
  chooseReplacement: "Choose a replacement",
  reloadRelatedData: "Reload related data",
};
type OptionalEmployeeLabel =
  | "employeeFunction"
  | "functionUnassigned"
  | "functionApprentice"
  | "functionJunior"
  | "functionSenior"
  | "roleUnknown"
  | "roleCustomer"
  | "roleEmployee"
  | "filterByStatus"
  | "allStatuses"
  | "addTitle"
  | "notFound"
  | "details"
  | "about"
  | "time"
  | "sections"
  | "linkedin"
  | "copyEmail"
  | "emailCopied"
  | "copyEmailError";
export type EmployeeLabels = { refreshError?: string } & Omit<
  typeof employeeLabels,
  OptionalEmployeeLabel
> &
  Partial<Pick<typeof employeeLabels, OptionalEmployeeLabel>>;

export function getEmployeeRoleLabel(role: Employee["role"], labels: EmployeeLabels) {
  if (role === "user") return labels.roleUser;
  const key = {
    unknown: "roleUnknown",
    customer: "roleCustomer",
    employee: "roleEmployee",
    admin: "roleAdmin",
  } as const;
  const label = key[getEmployeeRole(role)];
  return labels[label] ?? employeeLabels[label];
}
