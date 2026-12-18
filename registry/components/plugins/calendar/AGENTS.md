# Calendar

Read the [integration guide](../../../../docs/calendar.md) and the
[plugin requirements](../../../../openspec/specs/plugins/spec.md#requirement-calendar-plugin).

- `index.tsx` renders controlled views, navigation, event rows and FullCalendar time grids.
  The host owns events, selection actions, authorization, routing and list pagination.
- `model.ts` computes business-local ranges and indexes events by date. Preserve
  Monday-first weeks, exclusive ends and the rolling twelve months.
- `month.tsx` also renders the Reservations date picker. Keep availability and
  input handling with that caller. `year.tsx` owns keyboard movement and Day drilldown.

Run the Calendar and Reservations model tests, the standalone calendar and intranet
cases in `tests/showroom.browser.mjs`, and both Reservations browser suites.
