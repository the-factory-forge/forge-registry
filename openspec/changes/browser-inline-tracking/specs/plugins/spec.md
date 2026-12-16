## ADDED Requirements

### Requirement: Inline browser extension tracking

The extension transport SHALL preserve legacy clients while exposing authenticated inline timer operations and permitted classification creation through an opt-in v2 response.

#### Scenario: Empty start and metadata editing

- **WHEN** an employee starts with empty optional fields
- **THEN** a timer starts without a project, text or categories
- **AND** later inline metadata edits retain its identity/start and exact text with reviewed revisions

#### Scenario: Popup recovery and pause

- **WHEN** a popup closes during typing or a failed write
- **THEN** a per-site/employee draft is restored for review without automatically replaying commands
- **AND** pausing saves work while resuming excludes the break and retains metadata

#### Scenario: Compatible host and permission boundary

- **WHEN** a new or legacy client reads state or mutates a timer
- **THEN** its existing origin, active session, reviewed actor/revision and host permissions remain enforced
- **AND** GitHub scripts cannot retrieve popup recovery drafts or create arbitrary classification

## MODIFIED Requirements

### Requirement: Employee time tracking

Employees SHALL record their own time, with or without a project, using a timer or manually entered start and end times. Customer and internal projects use the existing project identity. The host SHALL authorize staff membership and project access. Admins alone maintain time targets and holiday settings. Time tracking SHALL work independently of Accounting.

#### Scenario: Opening the team time dashboard

- **WHEN** an employee opens Time
- **THEN** Dashboard opens first and shows recent team entries with employee, task, project and elapsed time within the host’s staff and project scope
- **AND** the rolling seven daily totals, current Monday–Sunday chart and activity graph for the current week and preceding eleven use business dates and one cutoff for active timers
- **AND** the current week’s report shows total and billable hours by project and task
- **WHEN** the viewer starts time from a recent entry on a project they may track
- **THEN** a new entry belongs to the viewer and uses that project and task
- **AND** switching an active timer requires confirmation against its reviewed revision, including within one project; cancellation preserves the active timer

#### Scenario: Connecting the browser extension from the tracker

- **WHEN** the tracker opens, returns from pairing or regains focus
- **THEN** it SHALL check the current site's connection without starting a pairing request
- **AND** it SHALL hide the connection button only when a supported extension confirms this site's connection
- **AND** the button SHALL remain available after cancellation, disconnection, revoked site access or an unsupported status check
- **WHEN** a signed-in user chooses **Connect browser extension** on the tracker
- **THEN** the page requests a one-time confirmation from an installed official build and opens that build’s confirmation page in the same tab
- **AND** the user confirms the initiating site in the extension without entering an endpoint or token
- **AND** a missing or incompatible extension leaves the tracker usable and offers the store listing

#### Scenario: Tracking from a browser extension

- **WHEN** a host mounts the Time Tracking storage companion's extension handler
- **THEN** only requests from an allowed extension origin (the Web Store build by default) with a current, eligible employee session can read state or change the timer
- **AND** session authentication checks current employment, rejects impersonation and forwards session renewal or deletion cookies
- **AND** state returns the employee identifier, authorized project choices and their running timer with its revision
- **AND** state advertises project creation only when the host supports it and the employee has permission
- **WHEN** a GitHub issue has no matching project and an authorized employee confirms creating one and starting or switching the timer
- **THEN** the host rechecks permission, repository matches and the reviewed timer revision, and commits project creation and the issue timer together
- **AND** cancellation, an ambiguous match or a rejected write creates no project and preserves the running timer
- **WHEN** a host enables passive status checks and the toolbar checks timer status in the background
- **THEN** the host verifies the current employee without extending the session and returns only whether their timer is running
- **WHEN** the employee starts or switches a timer
- **THEN** the existing timer service checks project access and applies the project’s billable default, including a new entry for a different task on the same project
- **AND** a stop preserves the active entry’s details
- **AND** a changed employee or timer revision rejects the write and requires fresh state

#### Scenario: Discarding a running timer from the extension

- **WHEN** the host supports running-entry deletion and the employee can access the running project
- **THEN** the extension state advertises deletion of the employee’s current entry
- **WHEN** the employee confirms deletion
- **THEN** the service checks ownership, project access and the reviewed running revision under the employee lock and permanently removes that entry regardless of its elapsed time
- **AND** cancellation or a rejected request preserves the entry, and completed entries and other employees’ timers are unaffected

#### Scenario: Recording a task and its billable status

- **WHEN** an employee starts, resumes or switches a timer
- **THEN** the tracker and service allow an empty task name and no project, so details can be completed later
- **AND** the dashboard offers quick starts only for named tasks
- **WHEN** an employee stops a timer or saves a manual entry
- **THEN** the task name is optional
- **WHEN** an employee fills out the tracker or manual entry form
- **THEN** they can choose a project from a searchable customer-grouped picker and turn off the preselected Billable toggle for an eligible project
- **AND** the plus button in the Time entries header opens the manual entry dialog, and the edit button on a completed entry opens it with the saved values
- **AND** manual entry uses the timer’s task and project controls and shows an editable `HH:mm:ss - HH:mm:ss` range with accessible names and a calendar for changing dates
- **AND** internal projects start non-billable
- **AND** the timesheet shows the saved details and durations by business day, including after edits and interval splits

#### Scenario: Deleting a completed time entry

- **WHEN** an employee selects Delete on their own completed entry
- **THEN** a destructive confirmation identifies the task, project and full time interval
- **AND** confirmation deletes the entire entry, including portions on other business days, and updates worked time and overtime
- **AND** cancellation preserves it; failure restores the row and keeps error and recovery controls available
- **AND** running entries retain a disabled delete control and read-only lists omit deletion
- **AND** the server checks staff membership, entry ownership, project access and the reviewed revision under the employee lock, rejecting missing, changed or running entries without deleting them

#### Scenario: Switching projects or correcting an overlap

- **WHEN** an employee starts a different project timer
- **THEN** the previous entry ends when the new entry starts, even across concurrent requests
- **WHEN** an employee confirms a manual save after reviewing overlaps
- **THEN** only the overlapping portions of their existing entries are replaced, with both sides preserved if split
- **AND** a conflict changed since review requires a fresh review

#### Scenario: Preserving short time entries

- **WHEN** an employee stops or switches a timer before one minute has elapsed
- **THEN** the exact elapsed interval and metadata are retained
- **WHEN** an employee saves a valid positive manual interval or confirms overlap trimming
- **THEN** short entries and surviving fragments are preserved without a minimum-minute threshold
- **AND** deleting unwanted time remains explicit

#### Scenario: Overtime and vacation

- **WHEN** staff view a selected business week
- **THEN** worked time is clipped to that week and compared with the employee’s normal target or its admin-set weekly override
- **WHEN** an employee requests vacation with dates and a day count
- **THEN** a manager can approve it from the shared pending queue and the employee can see the approved balance on the Vacations page and shared dates on the dedicated Public holidays page
- **AND** approval does not change the weekly target automatically

#### Scenario: Navigating Time and managing categories

- **WHEN** a staff member visits Time
- **THEN** dashboard, tracking, vacations and public holidays each have a localized, linkable path under `/time`
- **AND** employees can use their timer above the section links and keep an unfinished timer draft when switching sections
- **AND** previous tracker and holiday bookmarks preserve their context on redirect, and Time Categories bookmarks open the shared category manager in the current language
- **WHEN** a staff member manages shared categories
- **THEN** category management is separate from Time navigation and the shared category editor supports translated names and a two-level hierarchy
- **AND** staff may assign multiple optional shared categories to each time entry and deleting an assigned category requires a replacement
