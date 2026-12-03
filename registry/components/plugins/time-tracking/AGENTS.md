# Employee time tracking

`model.ts` owns interval cropping, elapsed time and business-week boundaries. The server service serializes every timer or manual edit by authenticated employee. Confirm overlap changes against the same rows the employee reviewed. Preserve the two retained intervals when a new entry cuts a hole in an older one.

The leave companion owns requested days, annual allowances and shared holiday dates. Keep weekly target changes explicit and admin-only. The host supplies staff membership, project access and manager permission. See the [integration guide](../../../../docs/time-tracking.md), [module requirements](../../../../openspec/specs/plugins/spec.md#requirement-employee-time-tracking) and [model tests](../../../../tests/time-tracking.test.mjs).

Time categories use the shared category editor and their own catalog. Only admins change the hierarchy. Preserve optional category assignments when cropping time entries.

`time-entries.tsx` owns the weekly list and manual entry dialog shared by the tracker and employee profiles. The list accepts `onSave` for the viewer’s own time.
