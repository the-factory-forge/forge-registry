# Calendar

Install the browser plugin to display a schedule from any authorized event source.

```sh
pnpm dlx shadcn@4.24.1 add @forge/calendar
```

The [showroom example](../src/routes/calendar.tsx) at `/calendar` binds view and
date to the URL. A host can also keep them in local React state.

```tsx
import { useState } from "react";

import { Calendar, type CalendarState } from "@/components/plugins/calendar";

export function Schedule() {
  const [state, setState] = useState<CalendarState>({ view: "week", date: "2028-02-29" });
  return (
    <Calendar
      state={state}
      onStateChange={setState}
      timeZone="Europe/Zurich"
      events={[
        {
          id: "1",
          title: "Workshop",
          start: "2028-02-29T09:00:00+01:00",
          end: "2028-02-29T11:00:00+01:00",
        },
      ]}
    />
  );
}
```

Use a local ISO date and one of `year`, `month`, `week`, `day` or `list`. Validate
shareable state in the host route. Pass `locale` and partial `labels` to translate
the English defaults. Include the installed source in Tailwind scanning and enable
CSS imports in the bundler and TypeScript project. The plugin imports the free
FullCalendar styles and uses the host's semantic colors.

## Events and navigation

- Give each event a unique string ID and ISO instants with offsets. The end is
  exclusive. Month and Year count each local date an event overlaps. Set
  `startDayOnly` for events counted only on their starting day.
- Supply all events or use `getCalendarRange(state, timeZone)` to load overlapping
  events for the visible period. The result is `{ from, to }` in UTC, including
  the 42 dates of the Monday-first month grid or a rolling year from the first
  of the selected month. List returns `undefined` and shows all supplied rows in
  order. Use `listFooter` for host pagination.
- Pass `undefined` events until loaded, `[]` for an empty result and `failed` on
  error. Use `loading` during refresh. Pass `feedback={null}` if the host toolbar
  already reports these states, or supply a custom status as `feedback`.
  The host owns retries and stale responses.
- `onEventSelect` receives the original event, including extra host fields.
  `renderEvent` customizes the content of Month and List rows. Week and Day use
  the event title and optional `className`.
- `CalendarMonth` provides the same date grid for standalone date selection.
  Pass the first of the month, selected date, labels, locale and change handlers.
  The [Reservations adapter](../registry/components/plugins/reservations/ui.tsx)
  demonstrates availability and range selection.
