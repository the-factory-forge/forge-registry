# Employee time tracking

Install `@forge/time-tracking` for the team dashboard and timesheet. Install `@forge/time-tracking-storage` for its PostgreSQL service. Add `@forge/time-tracking-leave` and `@forge/time-tracking-leave-storage` for vacation requests and the public holiday calendar. The vacation components can also be installed independently. [Showroom](https://registry.the-corner.swiss/en/time/dashboard)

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
export const { timeEntries, weeklyTargets } = timeSchema;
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

Staff can start or switch their project timer from a GitHub issue. From any tab, the extension toolbar lets them choose a project, enter a task and start tracking, or stop the running timer. Sign in to the customer’s site in Chrome, choose **Connect browser extension** next to the timer, confirm the displayed site in the extension and grant site access when Chrome asks. The extension uses the existing login session. If the extension is missing or outdated, the tracker links to its Chrome Web Store listing. See the [extension setup](https://github.com/the-factory-forge/forge-browser-extensions#install-and-connect).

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
});
```

`resolveEmployeeSession(request, appendSetCookie)` validates the current site session. To enable toolbar polling, supply `authenticateStatusSession` with the same checks and disable session renewal for that callback. The toolbar sends `{ action: "status" }` while the popup is closed. The handler reads the employee’s current timer and returns `{ running: boolean }`. Both callbacks check active employment and reject impersonation. Pass each cookie returned by the session provider to `appendSetCookie` to renew or clear the browser session. Return `null` for a missing or expired session and throw `Error("FORBIDDEN")` for an ineligible employee.

`listTrackableProjects(employee)` returns the same project choices the employee can use in the intranet. Use the version from the state response to confirm switches and stops.

Wire `deleteRunning: time.deleteRunning` to let employees discard their current entry from the popup. State includes `canDeleteRunning: true` when the running project is among the employee’s choices. After confirmation, send `{ action: "deleteRunning", actorId, expected }` with the reviewed running version. The service rechecks ownership, project access and revision under the employee lock and removes the entry, including its elapsed time.

When a repository has no matching project, a host can offer to create one and start the issue timer after the employee confirms. Supply `projectCreation.canCreate(employee)` using the host’s existing project-creation permission. Only eligible employees receive `canCreateProject: true` in the state response. `projectCreation.createAndStart(employee, repo, taskName, expected)` must recheck permission, repository matches and the reviewed timer under locks, then create the project and start its timer in one transaction. An ambiguous match requires resolution before tracking. Throw `Error("STALE_ENTRY")` if the review is stale.

The handler accepts JSON actions `state`, `start` and `stop`, plus the host-wired `status`, `deleteRunning` and `createAndStart` actions from an allowed extension origin. State includes `actorId`, project IDs and names, and the employee's running timer with its version. Writes must match the reviewed employee and timer version. Re-read state after a conflict. Installing the source alone does not expose the route.

## Team dashboard

Open Time on `/{locale}/time/dashboard`. The Dashboard tab comes first. Keep direct links to `/{locale}/time/tracking` for the personal timesheet. Mount the shared tracker above the navigation so its draft survives tab changes.

Supply the optional server-side `dashboardScope(context)` callback when adopting the dashboard. Return `{ employees, projects }`, two lists of `{ id, name }` for staff and readable projects on the viewer’s site. Resolve both lists from trusted host data. The showroom treats all employee roles as one team with access to every project. The service checks that the signed-in employee belongs to the configured scope before reading team data. Existing hosts can adopt the dashboard without a schema migration.

Call `time.dashboard(context)` and pass the result to `TeamTimeDashboard` as `data`, with the same business `zone`, the viewer’s `locale`, their own `running` entry, and `trackableProjectIds`. The four most recent entries include employee and project names. The last seven days, 12-week activity graph and Monday–Sunday report share a cutoff for running entries. Expand a project in the weekly table for total and billable time by task.

Wire `onStart(projectId, taskName, expectedRunning)` to `time.timer(context, projectId, expectedRunning, { taskName }, "new-entry")`. The service uses the current employee, checks project eligibility, and applies the project’s billable default. The dashboard confirms before switching a running timer, including a switch within one project. Refresh the dashboard and viewer’s timer after a write, on a stale timer error and periodically while displaying live data. Key the view by signed-in employee when switching sessions.

## Employee workspace

Load `time.sheet(context, date)` and pass its result to `TimeTracking` with the authorized project options, locale, IANA business timezone and Monday of the selected week. Include display names for previously used projects. Bind the week to the URL. The component’s `onTimer` and `onSave` callbacks call `time.timer` and `time.save`; reload the sheet after a successful write. To enable deletion, pass `onDelete(entry)` and call `time.deleteEntry(context, entry.id, entryVersion(entry))`, importing `entryVersion` from the time-tracking model. Resolve the callback after refreshing the sheet and any team reports; reject on failure. The service checks fresh staff membership, ownership, project access and the reviewed entry revision under the employee lock. It rejects active, missing or changed entries with `STALE_ENTRY`. No schema migration is required. Key the component by employee and week when changing scope.

The showroom mounts the same `TrackerBar` above the Time section links. The timer keeps its draft across navigation. The week picker, totals and entries belong to Tracking.

Pass project names and optional customer names to the searchable picker. The timer and manual form accept an optional task name. New entries on eligible projects start with Billable selected. Employees can turn it off for an entry. The service applies the same project default when creating an entry without an explicit flag. Existing entries default to an empty task name and non-billable when the host applies the additive `task_name` and `billable` migration. Forward the third `onTimer` argument to `time.timer(context, projectId, expectedRunning, details)`. Starting or switching saves the details on the new entry. Stopping saves any edits to the active entry. Use `allowBillable: false` for internal project choices and enforce the same policy with the service’s `canMarkBillable(context, projectId)` callback. The flag classifies time for later use.

Use **+** in **Time entries** to add a manual entry. The pencil beside a completed entry opens the same dialog for editing. The trash button confirms deletion of the entire completed entry, including portions shown on other days. Running entries must be stopped first. Cancellation keeps the entry; a failed deletion restores it and retains the confirmation for recovery. The dialog shows the start and end clocks as `HH:mm:ss - HH:mm:ss`. The calendar button sets their dates for backdated or overnight work. New entries use today in the current business week or Monday in another selected week.

A timer switch stops and starts at the same instant. Stopping or switching discards the previous entry when it lasted less than one minute. Manual saves under one minute succeed without changing any entries, including the original when editing. Confirmed overlap trimming also discards completed fragments under one minute and preserves running tails. Exactly one minute is retained. Custom host persistence must enforce the same minimum; existing saved entries are not cleaned up automatically.

Saving manual time returns the overlapping entries for review; pass back the returned token when the employee confirms. The service rechecks the affected entries under a per-employee transaction lock. It trims both sides when needed and preserves an active timer after a manual interval. Boundaries that only touch do not overlap. Times are instants. The host timezone defines calendar weeks and daylight-saving transitions. Overtime is elapsed time within the selected Monday–Sunday week minus its target. A missing target is shown as unset.

The Working hours form saves normal weekly hours effective from the selected week. Admins can inspect `time.sheet(context, date, employeeId)`. The storage service also supports a single-week override through `setTarget`. Targets are stored in minutes. To show the weekly list on its own, install `@forge/time-entries`. Import `TimeEntries` from `@/components/plugins/time-tracking/time-entries` and pass it to the employee profile’s `timeContent` slot. Load the selected employee’s sheet after authorization. Supply `week`, `zone`, `sheet.entries` as `entries`, and the same project and category options as the tracker. Pass `onSave` and `onDelete` only for the viewer’s own entries. Omit both for a read-only list. Key the list by employee and week.

## Vacation and holidays

Use `/{locale}/time/tracking` for the timesheet, `/{locale}/time/vacations` for vacation balances, requests and approvals, and `/{locale}/time/public-holidays` for the shared calendar. Old showroom links to `/{locale}/time/categories` redirect to `/categories`. Load `leave.year(context, year)` for `EmployeeVacation` and pass its holiday dates to `PublicHolidays`. Both components accept the host locale for displaying dates. Vacation balances and requested days use the same locale. Older links to `/{locale}/time-tracking`, including `?tab=public-holidays`, redirect in the showroom. Add `onRequest` for the employee’s dates and day count. Requests belong to one allowance year; submit separate requests for a year boundary so the employee can specify each year’s count. Managers load `pending` and use `review` to decide a request once. Only expose the manager controls to authorized reviewers. Admins use `allowance` and `holiday` to maintain allowances and the shared calendar. Refresh affected views after mutations.

Remaining days deduct approved requests, including future bookings. Taken days include approved requests whose end date has passed or is today. An admin adjusts a holiday week’s target separately. The showroom uses sample data in browser storage; consumer records belong in the host database.

## Time categories

Staff manage the [shared category tree](./categories.md) at `/categories`. Supply localized options from `time.categories(context)` to the timesheet. A timer or manual entry has at most one category. Replacement changes this assignment and preserves recorded hours. Existing sites must adopt the shared tree before enabling writes.
