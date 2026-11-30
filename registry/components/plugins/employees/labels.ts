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
  save: "Send invitation",
  adding: "Sending…",
  roleAdmin: "Admin",
  roleUser: "User",
  filterByStatus: "Filter by status",
  allStatuses: "All statuses",
  status: "Status",
  website: "Website",
  websiteVisible: "Visible on website",
  websiteHidden: "Hidden on website",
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
  edit: "Edit",
  editTitle: "Edit employee",
  editDescription:
    "Update the employee’s details. Changing their email requires verification again.",
  editError: "Could not save changes. Check the details and whether the email is already in use.",
  saveChanges: "Save changes",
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
export type EmployeeLabels = Omit<
  typeof employeeLabels,
  "filterByStatus" | "allStatuses" | "addTitle"
> & {
  filterByStatus?: string;
  allStatuses?: string;
  addTitle?: string;
};
