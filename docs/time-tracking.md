# Employee time tracking

Install `@forge/time-tracking` for the team dashboard and timesheet. Install `@forge/time-tracking-storage` for its SQLite service. Add `@forge/time-tracking-leave` and `@forge/time-tracking-leave-storage` for vacation requests and the public holiday calendar. The vacation components can also be installed independently. [Showroom](https://registry.the-corner.swiss/en/time/dashboard)

## Host setup

Compose the tables with the host’s existing staff identity and Projects table. Include the shared `pluginLocks` table once. Export the individual tables to Drizzle and generate and review the host migration before enabling writes. Historical work restricts deletion of its employee and project. Each project’s existing customer remains its owner, including internal projects under the company’s own customer record.

```ts
import {
  createLeaveSchema,
  createLeaveService,
} from "@/components/plugins/time-tracking/leave/server";
import { createTimeTrackingSchema } from "@/components/plugins/time-tracking/server/schema";
import { createTimeTrackingService } from "@/components/plugins/time-tracking/server/service.server";

const timeSchema = createTimeTrackingSchema(user, projects);
export const { timeEntries, timeEntryCategories, weeklyTargets } = timeSchema;
export { sharedCategories, categoryImports } from "@/components/utils/category-schema";
export const { vacationRequests, vacationAllowances, publicHolidays } = createLeaveSchema(user);

const time = createTimeTrackingService({
  db,
  schema: timeSchema,
  zone: businessTimeZone,
  staff: resolveStaff,
  canUseProject,
  isEmployee,
  dashboardScope: resolveDashboardScope,
});
const leave = createLeaveService({
  db,
  schema: { vacationRequests, vacationAllowances, publicHolidays },
  staff: resolveStaff,
  isEmployee,
});
```

`resolveStaff(context)` obtains the current employee ID and permissions from a fresh server session. Return null for guests and customer accounts. Supply the explicit `canApprove` permission for managers. `isEmployee(id)` verifies staff membership before admin access to another employee. `canUseProject(context, projectId)` checks the actual project and its persisted owner. Keep these callbacks, transports and migrations in the host. Map validation, permission and stale-write errors to safe localized responses.

## Browser extension

The tracker hides **Connect browser extension** when either supported build confirms this site's connection. It checks on load, on return from pairing and when the tracker regains focus after using the toolbar. The extension checks its saved endpoint and Chrome site access locally. Disconnecting or revoking access brings the button back. Builds without the `forge-time-tracking:connection-status` message keep the button visible.

Staff can start or switch their project timer from a GitHub issue. From any tab, the extension toolbar starts immediately with no project or task required. Employees can edit the running task, project, multiple categories and billable status inline, pause/resume, and create classifications when the host permits it. Sign in to the customer’s site in Chrome, choose **Connect browser extension** next to the timer, confirm the displayed site in the extension and grant site access when Chrome asks. The extension uses the existing login session. If the extension is missing or outdated, the tracker links to its Chrome Web Store listing. See the [extension setup](https://github.com/the-factory-forge/forge-browser-extensions#install-and-connect).

The `@forge/time-tracking-storage` item ships the HTTP handler. A host adopting this feature mounts `POST` and `OPTIONS` at `/api/extensions/time-tracking` with its own session, project and timer callbacks. The handler trusts the Chrome Web Store build by default. Hosts already configured with the project’s unpacked build (`chrome-extension://hlhbbgmbfabhkeijojpahcfnkehdjagl`) continue to support it alongside the store build. Any other explicit `extensionOrigin` remains exclusive to that origin.

```ts
import { createTimeTrackingExtensionHandler } from "@/components/plugins/time-tracking/server/extension.server";

export const handleTimerRequest = createTimeTrackingExtensionHandler({
  authenticateSession: resolveEmployeeSession,
  authenticateStatusSession: resolveEmployeeSessionWithoutRenewal,
  projectOptions: listTrackableProjects,
  running: time.running,
  timer: time.timer,
  deleteRunning: time.deleteRunning,
  workspacePath: "/internal/time-tracker",
  categories: { list: listCategoryOptions, create: createCategory },
});
```

`resolveEmployeeSession(request, appendSetCookie)` validates the current site session. To enable toolbar polling, supply `authenticateStatusSession` with the same checks and disable session renewal for that callback. The toolbar sends `{ action: "status" }` while the popup is closed. The handler reads the employee’s current timer and returns `{ running: boolean }`. Both callbacks check active employment and reject impersonation. Pass each cookie returned by the session provider to `appendSetCookie` to renew or clear the browser session. Return `null` for a missing or expired session and throw `Error("FORBIDDEN")` for an ineligible employee.

`listTrackableProjects(employee)` returns the same project choices the employee can use in the intranet. Use the version from the state response to confirm switches and stops.

Wire `deleteRunning: time.deleteRunning` to let employees discard their current entry from the popup. State includes `canDeleteRunning: true` when the running project is among the employee’s choices. After confirmation, send `{ action: "deleteRunning", actorId, expected }` with the reviewed running version. The service rechecks ownership, project access and revision under the employee lock and removes the entry, including its elapsed time.

When a repository has no matching project, a host can offer to create one and start the issue timer after the employee confirms. Supply `projectCreation.canCreate(employee)` using the host’s existing project-creation permission. Only eligible employees receive `canCreateProject: true` in the state response. `projectCreation.createAndStart(employee, repo, taskName, expected)` must recheck permission, repository matches and the reviewed timer under locks, then create the project and start its timer in one transaction. An ambiguous match requires resolution before tracking. Throw `Error("STALE_ENTRY")` if the review is stale.

The handler accepts JSON actions `state`, `start` and `stop`, plus the host-wired `status`, `deleteRunning` and `createAndStart` actions from an allowed extension origin. State includes `actorId`, project IDs and names, and the employee's running timer with its version. For older extensions that require a nonempty project ID, an unassigned running timer uses the wire-only `__unassigned__` value, which is never listed as a selectable project. Revisions over 4 KB use an opaque hash; the handler resolves and rechecks it before calling storage. Writes must match the reviewed employee and timer version. Re-read state after a conflict. Installing the source alone does not expose the route.

Clients opt into editable state with `{ action: "state", apiVersion: 2 }`. It includes `apiVersion`, nullable `running.projectId`, running `id`, `start`, `taskName`, `categoryIds`, `billable` and `version`, project `allowBillable`, category options and explicit creation/deletion capabilities. `workspacePath` optionally provides a same-origin link to the host timesheet and reports. Plain `state` keeps the legacy response unchanged.

Send `{ action: "start", actorId, expected, projectId: null }` to start empty. Optional `taskName`, `categoryIds` and `billable` use the shared entry validators. `update` requires the current revision and nullable project; it updates metadata without changing the entry ID/start. `stop` with those same fields saves them atomically before closing; a legacy stop without fields retains its behavior. The service preserves every positive duration, including less than one minute.

Supply `categories.list(employee)` with authorized `{ id, name }` options; optional `categories.create(employee, name)` delegates to the host's category service and permissions. Optional `projectCreation.create(employee, name)` creates a project without starting another timer, under the existing `canCreate` policy. Both creation actions require the reviewed actor and are reauthorized on each call. V2 distinguishes `canCreateProject` from `canCreateIssueProject`; legacy GitHub project-and-start remains atomic. A creation callback must perform its own authoritative permission check.

The popup stores drafts in trusted extension-local storage keyed by endpoint and employee. Failed or interrupted writes restore fields for review without replaying commands. Inline saves use optimistic feedback, retain newer typing, and show retry after conflicts. Pause closes the interval with its fields; resume starts a new one, excluding the gap. Timesheet history and reports remain on the host site.

## Team dashboard

Open Time on `/{locale}/time/dashboard`. The Dashboard tab comes first. Keep direct links to `/{locale}/time/tracking` for the personal timesheet. Mount the shared tracker above the navigation so its draft survives tab changes.

Supply the optional server-side `dashboardScope(context)` callback when adopting the dashboard. Return `{ employees, projects }`, two lists of `{ id, name }` for staff and readable projects on the viewer’s site. Resolve both lists from trusted host data. The showroom treats all employee roles as one team with access to every project. The service checks that the signed-in employee belongs to the configured scope before reading team data. Existing hosts can adopt the dashboard without a schema migration.

Call `time.dashboard(context)` and pass the result to `TeamTimeDashboard` as `data`, with the same business `zone`, the viewer’s `locale`, their own `running` entry, and `trackableProjectIds`. The four most recent entries include employee and project names. The last seven days, 12-week activity graph and Monday–Sunday report share a cutoff for running entries. Expand a project in the weekly table for total and billable time by task.

Wire `onStart(projectId, taskName, expectedRunning)` to `time.timer(context, projectId, expectedRunning, { taskName }, "start")`. The service uses the current employee, checks project eligibility, and applies the project’s billable default. The dashboard confirms before switching a running timer, including a switch within one project. Refresh the dashboard and viewer’s timer after a write, on a stale timer error and periodically while displaying live data. Key the view by signed-in employee when switching sessions.

## Employee workspace

Load `time.sheet(context, date)` and pass its result to `TimeTracking` with the authorized project options, locale, IANA business timezone and Monday of the selected week. Include display names for previously used projects. Bind the week to the URL. The component’s `onTimer` and `onSave` callbacks call `time.timer` and `time.save`; reload the sheet after a successful write. To enable deletion, pass `onDelete(entry)` and call `time.deleteEntry(context, entry.id, entryVersion(entry))`, importing `entryVersion` from the time-tracking model. Resolve the callback after refreshing the sheet and any team reports; reject on failure. The service checks fresh staff membership, ownership, project access and the reviewed entry revision under the employee lock. It rejects active, missing or changed entries with `STALE_ENTRY`. Key the component by employee and week when changing scope.

The showroom mounts the same `TrackerBar` above the Time section links. The timer keeps its draft across navigation. The week picker, totals and entries belong to Tracking.

Start, resume or switch with no task or project required. Task names fit within 250 characters. The dashboard offers quick starts only for named tasks. Stopping a timer and saving manual entries still allow an empty name. Unassigned time is non-billable and remains visible in authorized reports. The description is saved exactly as entered, including its spaces. Enter starts an idle timer and saves edits on a running timer; it never stops one. The stop button captures all current fields, including a project selected just before stopping. Metadata edits on the active timer and completed rows save inline after a short pause. Optimistic updates retain a failed draft and offer Retry. Keep the tracker keyed by employee, not running-entry ID, so a start response cannot discard text typed during the request.

Forward all four `onTimer` arguments to `time.timer(context, projectId, expectedRunning, details, mode)`. `mode: "start"` starts even with `projectId: null`; `mode: "update"` changes the active entry in place, preserving its ID and start. `mode: "stop"` saves the supplied project and metadata while stopping atomically. Null project with no mode still means stop for existing callers. `"new-entry"` retains the legacy explicit project-switch behavior. Resolve callbacks only after canonical host data refreshes; reject failed writes rather than swallowing errors in another mutation wrapper.

Pass project names and optional customer names to the searchable picker. Selecting an eligible project defaults to Billable; employees can turn it off. Use `allowBillable: false` for internal projects and enforce that policy with `canMarkBillable(context, projectId, tx)`. The service checks both old and new project access when editing. Pass optional `onCreateProject(name)` and `onCreateCategory(name)` callbacks to `TrackerBar`, `TimeTracking` and standalone `TimeEntries`. They return a persisted `{ id, name }` (with project billability), refresh options, and reject failures. Only expose permitted creation actions; the host must recheck permission on every write. Failed creation retains the entered name without assigning a fake record.

Use **+** in **Time entries** to add a manual entry. The pencil beside a completed entry opens the same dialog for editing. The trash button confirms deletion of the entire completed entry, including portions shown on other days. Running entries must be stopped first. Cancellation keeps the entry; a failed deletion restores it and retains the confirmation for recovery. The dialog shows the start and end clocks as `HH:mm:ss - HH:mm:ss`. The calendar button sets their dates for backdated or overnight work. New entries use today in the current business week or Monday in another selected week.

A timer switch stops and starts at the same instant. Every elapsed interval is retained, including timers and manual entries shorter than one minute and short fragments preserved by overlap trimming. Starting and stopping in the exact same millisecond records no entry because no time elapsed. Manual intervals must have an end strictly after their start. Delete an unwanted entry explicitly.

Saving manual time returns the overlapping entries for review; pass back the returned token when the employee confirms. The service rechecks the affected entries under a per-employee transaction lock. It trims both sides when needed and preserves an active timer after a manual interval. Boundaries that only touch do not overlap. Times are instants. The host timezone defines calendar weeks and daylight-saving transitions. Overtime is elapsed time within the selected Monday–Sunday week minus its target. A missing target is shown as unset.

The Working hours form saves normal weekly hours effective from the selected week. Admins can inspect `time.sheet(context, date, employeeId)`. The storage service also supports a single-week override through `setTarget`. Targets are stored in minutes. To show the weekly list on its own, install `@forge/time-entries`. Import `TimeEntries` from `@/components/plugins/time-tracking/time-entries` and pass it to the employee profile’s `timeContent` slot. Load the selected employee’s sheet after authorization. Supply `week`, `zone`, `sheet.entries` as `entries`, and the same project and category options as the tracker. Pass `onSave` and `onDelete` only for the viewer’s own entries. Omit both for a read-only list. Key the list by employee and week.

## Vacation and holidays

Use `/{locale}/time/tracking` for the timesheet, `/{locale}/time/vacations` for vacation balances, requests and approvals, and `/{locale}/time/public-holidays` for the shared calendar. Old showroom links to `/{locale}/time/categories` redirect to `/categories`. Load `leave.year(context, year)` for `EmployeeVacation` and pass its holiday dates to `PublicHolidays`. Both components accept the host locale for displaying dates. Vacation balances and requested days use the same locale. Older links to `/{locale}/time-tracking`, including `?tab=public-holidays`, redirect in the showroom. Add `onRequest` for the employee’s dates and day count. Requests belong to one allowance year; submit separate requests for a year boundary so the employee can specify each year’s count. Managers load `pending` and use `review` to decide a request once. Only expose the manager controls to authorized reviewers. Admins use `allowance` and `holiday` to maintain allowances and the shared calendar. Refresh affected views after mutations.

Remaining days deduct approved requests, including future bookings. Taken days include approved requests whose end date has passed or is today. An admin adjusts a holiday week’s target separately. The showroom uses sample data in browser storage; consumer records belong in the host database.

## Draft recovery and pause

Pass a stable, site-local employee identity as `draftScope` to `TrackerBar`, `TimeTracking` and standalone editable `TimeEntries`. Keep the component keyed by that identity. The origin and encoded scope isolate browser drafts; read-only employee views omit the scope. Metadata and incomplete manual-entry fields are written to local storage as they change, before the debounce or request. Storage denial keeps editing usable and shows that local recovery is unavailable.

Reloading restores unsaved fields for explicit review. Save/Enter or the existing start/stop controls submit the reviewed fields against current server revisions. Recovery never starts, stops or retries a timer automatically. Confirmed writes clear matching drafts, newer typing survives a response, and explicit cancellation clears a manual draft. Drafts stay in this browser, are not an encrypted server backup, and are separate from confirmed entries. Hosts should clear their private browser data on sign-out according to their session policy.

Pause closes the active interval atomically with its current metadata and retains those fields locally. Resume starts a new interval with the same fields and categories; the break creates no work entry. The paused state survives reload. Stop while paused clears the resume fields without deleting already recorded work. Each interval retains its own clock and the report adds the work intervals. This does not add an absence policy or infer inactivity.

## Weekly reports and CSV

`TimeEntries` exports the authorized entries supplied by the host. To show inline filters, pass controlled `filters` and `onFiltersChange`. The `timeReportFilters` schema owns `timeProject`, `timeCategory` and `timeBillable`; bind them to host URL search state, retain other search/hash values, and support reload and browser navigation. The special project value `__unassigned__` selects unassigned work. Category membership, project and billability filters intersect; a multi-category entry is counted once.

The filtered total, billable total and CSV use the same intervals clipped to the selected business week. Running entries share the current render's cutoff. CSV includes UTC start/end, readable project/category names, exact text, billability and duration in seconds including fractions. It quotes fields and neutralizes formula-leading user text for spreadsheets. Export changes no data and grants no access beyond the host's authorized sheet. No rounding, PDF export, invoicing or cross-employee report is added.

## Time categories

Staff manage the [shared category tree](./categories.md) at `/categories`. Supply localized options from `time.categories(context)` to the timesheet. A timer or manual entry accepts multiple UUIDs in `categoryIds` (an empty array clears them). Storage normalizes duplicate IDs and validates every category. Splits preserve all assignments. Shared category replacement updates and deduplicates assignments without changing recorded hours. Include `timeCategoryUsage(timeSchema)` alongside every other installed category consumer in the shared manager.

### Migrating existing time entries

Export `timeEntryCategories` in the host schema. For SQLite, stage each non-null legacy `time_entry.category_id` with its entry ID before rebuilding `time_entry` with nullable `project_id` and no category column. Ensure any legacy index named `time_entry_category` is gone before creating the join table of that name. Restore the links **after** the rebuild to avoid losing them to a cascading delete. Verify the staged and restored counts, foreign keys, duration check and one-running-timer index before committing the migration. Verify historical text, intervals, billability and assignments on disposable data. Deploy the new schema and writers together: old single-category writers cannot run after this migration. A source rollback alone cannot reverse it. No live migration is implied by installing source.
