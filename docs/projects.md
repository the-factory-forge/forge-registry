# Projects

`@forge/projects` provides a project directory, an embeddable list, creation,
and Details and Documents pages. It installs source at `@components/plugins/projects`
and requires `@forge/customers`. Installing customers alone does not install
projects. Neither plugin contains backend or authentication code.

## Install and update

Configure the `@forge` namespace as described in [README](../README.md), then:

```bash
pnpm dlx shadcn@4.22.1 add @forge/projects
```

The item includes customers, cn, Link shims, Base UI, and Lucide. React and a
Tailwind 4 setup with semantic shadcn tokens are host prerequisites. It uses no
showroom CSS helpers, router, query client, form library, or notification service.
Updates copy source; review changes and keep host adapters outside managed
plugin directories. Updates do not synchronize deployed websites automatically.

## Components and host responsibilities

| Export              | Purpose                                                 |
| ------------------- | ------------------------------------------------------- |
| `ProjectsPage`      | Page wrapper around the searchable directory            |
| `ProjectsList`      | Directory card suitable for a customer Projects section |
| `ProjectDetailPage` | Project summary, Details form and Documents tab         |
| `ProjectNewPage`    | Creation heading and shared form                        |

Props, `Project`, `ProjectFormValues`, `ProjectAssignee`, `ProjectStatus`,
`ProjectSection`, and `ProjectsLabels` are exported from the plugin entrypoint.
Every component accepts `className`, partial English `labels` overrides, and a
stable `linkComponent` implementing `LinkProps` from `@/components/link`.
Destinations are supplied by the host, including locale and customer context.
Framework route files are not shipped.

The directory receives `projects`, `customers`, optional `assignees`, controlled
`search`/`onSearchChange`, `loading`/`error`, optional `createHref`, required
`getProjectHref`, optional `getCustomerHref`, optional `onDelete(id)`, and optional `onStatusChange(id, status)`.
The host searches/fetches records. `customerId` additionally scopes the supplied
projects and hides Owner. Missing create/delete props hide those controls.
Customer company names take precedence over contact names. Project lists and
detail summaries do not display website URLs.

Detail receives `project`, `sectionHrefs: { details, drive }`, `section` (default
`details`), `onSave(values)`, optional `onDelete(id)`, and optional
`onStatusChange(id, status)` and `driveContent`. Pass `backHref` to show a Projects
breadcrumb. The Documents tab renders the host’s `driveContent`. The optional
[Projects–Drive connector](./projects-drive.md) supplies the document gallery. Project avatars are display-only. Creation takes `backHref` and
`onCreate(values)` and has no summary, section navigation, or deletion.

All mutation callbacks return `Promise<void>`: resolve after success, reject on
failure. Check SDK error-return objects and throw in the adapter if necessary.
The plugin prevents duplicate submissions and reports overridable generic
feedback. The host owns persistence, access checks, reloading data, and
navigation after creation/deletion. Hiding an action is not authorization.

While the first project request is pending, pass `project={null}` with the same
Back link and section links to show the loading summary and disabled Details
fields. Supply the record and its callbacks when the request succeeds.

## Change status from a badge

The detail header and table use the shared [status picker](./status.md#status-picker)
to choose Draft, Pending, Done or Canceled. Selection updates immediately and rolls back on
failure. The menu reports errors and permits retry; success closes it and shows
the existing confirmation toast. Loading and pending operations disable mutations.

The table enables its picker when `onStatusChange(id, status)` is supplied.
The detail header uses that callback when supplied, otherwise `onSave` with the
saved name and description plus the selected status. Unsaved form edits remain
in the form. After a successful badge update, its Status field adopts the new
value so a later form save does not restore the old status. A rejected badge update
preserves all draft fields. These callbacks must enforce server authorization.

## Customer composition

```tsx
import { CustomerDetailPage } from "@/components/plugins/customers";
import { ProjectsList } from "@/components/plugins/projects";

// Inside the host customer route. Data, callbacks, and URLs come from the host.
<CustomerDetailPage
  {...customerPageProps}
  section="projects"
  projectsContent={
    <ProjectsList
      projects={projects}
      customers={customers}
      assignees={assignees}
      customerId={customer.id}
      search={search}
      onSearchChange={setSearch}
      createHref={`/projects/new?customerId=${encodeURIComponent(customer.id)}`}
      getProjectHref={(project) =>
        `/projects/${encodeURIComponent(project.id)}?customerId=${encodeURIComponent(customer.id)}`
      }
      onDelete={deleteProject}
    />
  }
/>;
```

This composition belongs to the host. The customers plugin never imports
projects. Hosts compose the Documents tab through `driveContent`. Installing Projects alone keeps Drive optional.

## Form and ownership contract

`Project` requires `id`, `name`, `ownerId`, and `status`; nullable optional fields
are `description`, `posterImage`, and `assigneeId`. Status values are
`draft`, `pending`, `done`, and `canceled`, with creation defaulting to
`draft`. Override their labels with `draft`, `pendingStatus`, `done`, and
`canceled`. The existing `pending` label still applies while a form saves.

Both shared forms edit only Name, Status, and Description. Website URL, Owner,
and Assignee controls are site-specific and belong in host-owned UI when needed.
The forms need no customer or assignee directories. The existing directory and
summary may still display metadata supplied by the host.

When creating from a customer, take its ID from authorized host context and add
it in `onCreate`. A standalone creation route must collect or resolve that context
outside the shared form. For updates, merge the three submitted fields into the
existing record so ownership and assignment are preserved. Never infer a
reassignment from a customer query parameter.

The host must enforce customer ownership again on every server write. An
`ownerId` is not proof of authorization or an existing customer. Use database
referential integrity and a deletion policy that never leaves orphaned
projects. The showroom rejects customer deletion while projects remain. No
migrations or database entries are created by this plugin.

`ProjectFormValues` contains `name`, `status`, and `description`. Name is trimmed
and required; description is trimmed and limited to 5,000 characters. Empty
descriptions submit as empty strings; translate to database null in the host if
needed.

### Updating existing hosts

Update status values in host forms, URL filters, and stored records together.
Map `requested` to `draft`, `prospect` and `under-construction` to `pending`,
and `production` to `done`. Canceled is new. Hosts that need to keep the
previous distinction between prospect and construction should preserve it in a
host-owned field before converting.

For the default PostgreSQL companion, include this change in the host migration
and coordinate it with the deployment that adopts the new values.

```sql
BEGIN;
ALTER TABLE project DROP CONSTRAINT project_status;
UPDATE project
SET status = CASE status
  WHEN 'requested' THEN 'draft'
  WHEN 'prospect' THEN 'pending'
  WHEN 'under-construction' THEN 'pending'
  WHEN 'production' THEN 'done'
END
WHERE status IN ('requested', 'prospect', 'under-construction', 'production');
ALTER TABLE project ALTER COLUMN status SET DEFAULT 'draft';
ALTER TABLE project ADD CONSTRAINT project_status
  CHECK (status IN ('draft', 'pending', 'done', 'canceled'));
COMMIT;
```

This narrows the form callback contract. Stop reading `url`, `ownerId` and
`assigneeId` from `onCreate` or `onSave` values. Remove `ProjectDirectoryProps` and
the former directory props, including `defaultOwnerId` and `lockOwner`, from form
page adapters. Supply ownership in the host create callback and preserve existing
metadata on update. Remove obsolete picker/field label overrides, including
`website`, `visit` and `noWebsite`, and stop using `safeProjectUrl`. `Project` no
longer declares `url`. The persistence schema retains its legacy `url` column to
preserve stored data; the shared service does not write it. No database
migration or stored-data deletion is part of this change.

Drafts survive same-project rerenders and failed saves. Switching project ID
resets the form. For creation, the host can change the page key when its customer
context changes. Leaving Details discards its draft.
To reload a form deliberately from refreshed server values, remount the page
with a host-controlled React key. Pending mutations disable form controls;
deletion requires confirmation and supports Escape/cancellation focus return.

## Showroom and validation

Visit `/en/projects`, `/en/projects/new`, `/en/projects/website`, and
`/en/projects/website/documents`. The customer preview enables **Projects integration** by default to show a real
list of customer-owned sample projects. Disable it to inspect the independent
customers plugin. Shared mock state survives client navigation
between both directories and resets on reload; passwords are never stored.

Controls simulate list loading/failures, mutation failures, action visibility,
and host Drive content. Standalone creation demonstrates a host-owned customer
selector; creation from Customers already has that context. The preview enforces
customer ownership in its callbacks. It has no real storage or services.

Run `pnpm test` and `pnpm test:browser` against a running showroom (override
`TEST_BASE_URL` when needed), plus the standard contributor checks. Verify a
local-registry shadcn install and consumer typecheck, and check that installing
customers alone does not install projects. TC migration remains a separate task.

## Action confirmations

Successful updates use the shared [action toast](./action-toast.md). Errors stay
with the form. The dependency installs automatically; wrap the persistent host
layout in `ActionToastProvider` to retain confirmations across navigation and
translate its Close label. Existing callback and label props are unchanged.

## Optimistic updates

See the [optimistic action contract](./optimistic-actions.md) for immediate UI
changes, rollback, server-confirmed operations and host callback requirements.
The plugin installs its TanStack Query dependency through `@forge/optimistic-action`.

## Optional persistence companion

Install `@forge/projects-storage` for `createProjectsSchema(customers)`,
`createProjectsService(options)`, validation/options and inferred `ProjectRecord`.
Compose the customer profile from `customers-storage` and follow the
[persistence guide](./persistence.md). The service offers `list(ownerId, query)`,
`get`, `create(ownerId, input)`, `update`, `setStatus` and `remove` through
`client(context)`. Hosts supply the authorized owner from trusted context.

The `authorize(context, action, ownerId, projectId)` callback checks persisted
ownership for reads and mutations. Ordinary edits accept only name, status and
description; URL, poster, assignee and ownership remain intact. Foreign keys
restrict account/profile deletion while projects remain. Map `ProjectsError.code`
(`INVALID`, `FORBIDDEN`, `NOT_FOUND`, `IN_USE`, `STORAGE`) to safe host responses.
Routing, invitations, assignment editors and external integrations stay host-owned.

The list query is `{ search?, pageSize?, cursor? }` and returns `{ items, nextCursor }`.
Pages default to 50 candidates, cap at 100 and authorize persisted ownership and
each returned project. An empty authorized page can still have a next cursor.
Compose `TablePagination` without an unfiltered total and retain URL-owned search,
owner and page state. See the [bounded directory contract](./persistence.md#bounded-customer-and-project-directories).

## Deleting projects with linked time

Install `@forge/projects-time-tracking` for the confirmation, or install
`@forge/projects-time-tracking-server` to include the PostgreSQL integration.
Use `deleteControl` on project lists and detail pages, or mount
`ProjectTimeDeleteButton` beside a host-owned project action.

```tsx
function DeleteProjectWithTime(control: ProjectDeleteControlProps) {
  return <ProjectTimeDeleteButton {...control} client={deletionClient} />;
}

<ProjectsPage {...props} deleteControl={DeleteProjectWithTime} />;
```

The connector checks for linked entries when the dialog opens. Empty projects
use a plain confirmation. When entries exist, staff must choose to transfer them
to an eligible project or permanently delete them. Transfer keeps the original
entry IDs, dates, billability and running timers. Deleting linked entries also
discards any running timer on that project. While the slot is supplied, project
lists use the supplied control for individual deletions and omit bulk deletion.

Bind `deletionClient.details` and `deletionClient.remove` to authenticated host
routes using `createProjectTimeDeletion(options).client(context)`. Supply the
installed time entry table and implement these host callbacks:

- `staff` identifies active staff and the admin permission to manage entries
  logged by others.
- `authorizeDelete` checks the persisted source project. For removal, take its
  row lock with `FOR UPDATE` on the supplied transaction before authorizing it.
- `transferTargets` returns only eligible destination IDs and names, filtered by
  the current actor’s permissions and the supplied billable flag. Recheck
  destination access and billability inside the transaction on submission.
- `deleteProject` deletes the source using that transaction and throws on failure.
  Host project guards and related persistence checks still apply.

Translate labels as needed. Refresh project data and time reports when a mutation
returns `deleted`. Other results leave the dialog open and are safe to pass from
the server. Map unknown errors to your normal safe error response. The connector
uses the existing restrictive foreign key and category lock, with no migration.
It rechecks permissions and the reviewed entry count before changing data.

## List sorting

The list sorts project names, displayed owner and assignee names, and status. The customer-scoped list omits the common owner column. Bind `sort` and `onSortChange` to the host URL and supply all matching projects. Both lists start with ascending project name and remember their selections independently.
