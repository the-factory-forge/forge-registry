# Employees

Employees manages staff accounts through an admin-only directory. Read
[Employee UI](../../../../docs/intranet-auth.md#employee-ui),
[photos and retention](../../../../docs/employees.md) and the
[Employees requirements](../../../../openspec/specs/plugins/spec.md#requirement-employees-plugin)
for the affected flow.

## Logic and ownership

- `index.tsx` composes the paginated directory, invitation dialog and row actions.
  Edit links open `employee-edit-page.tsx` at the host’s `/employees/:id` route.
  Load its record by ID after authorization, independently of the directory page.
  Hosts can supply `timeContent` for the Time tab, to show the shared [Time entries list](../../../../docs/time-tracking.md#employee-workspace) for the selected employee.
  `schema.ts` shares function and role validation with the server.
  `employee-function-field.tsx` provides the optional selector for both forms.
- `server/employees.server.ts` creates a request-scoped `createEmployeeService`
  around the host's auth API and fresh actor. When Customers is installed, the
  host `directory` adapter excludes customer profiles before paging and mutations.
- Creation persists an account requiring password setup, then sends its invitation.
  Delivery failure returns the created account with `invitationSent: false` so an
  administrator can resend. Pending invitations take precedence over verification.
- `employee-delete-dialog.tsx` reviews host-supplied related-data groups. With a
  deletion adapter, single and bulk deletion use its preview/token/decision flow.
  The server's `removeEmployee` callback owns the complete atomic retention and
  account removal; it replaces provider deletion without a fallback after failure.
- `employee-picker-dialog.tsx` renders host-authorized options. Hosts own search state and the selected ID.
- `employee-photo-field.tsx` opens the shared media library and crops local files
  and host-authorized library images to WebP before the host upload callback.
  Photo writes are immediate and separate from saving account fields. Website
  visibility and public biography data remain host-supplied.

## Change boundaries

Employee pages require authenticated `currentUserRole` and render nothing for
non-admins. Hosts guard routes before loading data, hide employee navigation from
non-admins and keep reads/mutations behind fresh-session admin authorization.
UI checks never replace the service guard. Keep the list free of an enable/disable
access action, retain deletion confirmation and prevent self-deletion or loss of
the current administrator's role. Retention adapters must commit all selected
accounts together; their `Promise<void>` cannot represent partial success.

## Checks

Use [service tests](../../../../tests/employees.test.mjs),
[directory browser tests](../../../../tests/employees.browser.mjs) and
[collaboration browser tests](../../../../tests/employee-collaboration.browser.mjs).
For membership or transaction changes, also inspect
[customer/project persistence tests](../../../../tests/persistence/customers-projects.integration.mjs).
The showroom adapter is `src/showroom/employees-preview.tsx`.
