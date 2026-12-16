# Employee time tracking

`model.ts` owns interval cropping, elapsed time and business-week boundaries. The server service serializes every timer or manual edit by authenticated employee. Confirm overlap changes against the same rows the employee reviewed. Preserve the two retained intervals when a new entry cuts a hole in an older one.

The tracker checks the site's connection on mount, page return and focus. Hide **Connect browser extension** only when a known build confirms the connection. Keep checks read-only. Only the button requests a one-time nonce and opens the confirmation page in the same tab. Keep the store and unpacked IDs in `browser-extension.ts`.

`server/extension.server.ts` exposes the timer transport shipped with storage. The host verifies the current employee session and supplies authorized employees and projects. Use the service’s running-entry read for passive toolbar status and keep session expiry intact. Preserve the employee and running revision checks on extension writes. The popup may discard the employee’s reviewed running entry with `deleteRunning` when its project is accessible. Keep completed timesheet deletion on `deleteEntry`. Hosts that support confirmed project creation own its permission, name matching and atomic project-and-timer transaction. See the [transport tests](../../../../tests/time-tracking-extension.test.mjs).

The leave companion owns requested days, annual allowances and shared holiday dates. Keep weekly target changes explicit and admin-only. The host supplies staff membership, project access and manager permission. See the [integration guide](../../../../docs/time-tracking.md), [module requirements](../../../../openspec/specs/plugins/spec.md#requirement-employee-time-tracking) and [model tests](../../../../tests/time-tracking.test.mjs).

Time entries use the [shared categories](../../../../docs/categories.md) managed by active staff at `/categories`. Preserve all optional `categoryIds` assignments when cropping time entries.

`time-entries.tsx` owns the weekly list and manual entry dialog shared by the tracker and employee profiles. The list accepts `onSave` and `onDelete` for the viewer’s own time. Deletion reuses `record-deletion` confirmation and rollback; the service checks the reviewed `entryVersion` under the employee lock and rejects active timers.

`dashboard-model.ts` summarizes the host’s authorized staff and projects using one cutoff and the business timezone. `dashboard.tsx` renders team reports and starts timers only for the viewer. Preserve the timer revision captured before a switch confirmation. Verify the team report and switch boundaries with the model, browser and persistence time tracking tests.

Start with `mode: "start"` to allow a null project. Stop with `mode: "stop"` and the current project to capture all visible fields atomically. Metadata updates use `mode: "update"` and preserve the running identity and start. Keep the tracker mounted across timer revisions, propagate rejected host writes, and resolve only after canonical data refreshes. Export the assignment table and backfill existing categories before removing the legacy column; see the integration guide.

Preserve every positive duration, including short manual entries and trimmed fragments. A same-millisecond start/stop has no elapsed interval. Pass employee-scoped `draftScope` for local recovery, keep restored drafts under explicit review and never replay failed commands automatically. Pause closes an interval; resume starts a new one without counting the gap. Report filters belong to host URL state and CSV must use the same authorized, clipped rows and safe spreadsheet quoting. See the integration guide and time report/draft browser tests.

The extension transport negotiates editable state with `apiVersion: 2`; keep plain state compatible with published GitHub clients. Start without project or text. Delegate classification creation to host services, preserve nullable project and all metadata on update/stop, and keep popup drafts private to extension pages. See the integration guide for the v2 contract.
