# Employee time tracking

`model.ts` owns interval cropping, elapsed time and business-week boundaries. The server service serializes every timer or manual edit by authenticated employee. Confirm overlap changes against the same rows the employee reviewed. Preserve the two retained intervals when a new entry cuts a hole in an older one.

The leave companion owns requested days, annual allowances and shared holiday dates. Keep weekly target changes explicit and admin-only. The host supplies staff membership, project access and manager permission. See the [integration guide](../../../../docs/time-tracking.md), [module requirements](../../../../openspec/specs/plugins/spec.md#requirement-employee-time-tracking) and [model tests](../../../../tests/time-tracking.test.mjs).

Time entries use the [shared categories](../../../../docs/categories.md) managed by active staff at `/categories`. Preserve optional category assignments when cropping time entries.

`time-entries.tsx` owns the weekly list and manual entry dialog shared by the tracker and employee profiles. The list accepts `onSave` and `onDelete` for the viewer’s own time. Deletion reuses `record-deletion` confirmation and rollback; the service checks the reviewed `entryVersion` under the employee lock and rejects active timers.

`dashboard-model.ts` summarizes the host’s authorized staff and projects using one cutoff and the business timezone. `dashboard.tsx` renders team reports and starts timers only for the viewer. Preserve the timer revision captured before a switch confirmation. Verify the team report and switch boundaries with the model, browser and persistence time tracking tests.
