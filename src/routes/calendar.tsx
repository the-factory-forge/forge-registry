import { createFileRoute } from "@tanstack/react-router";
import { Temporal } from "temporal-polyfill";
import { z } from "zod";

import { Calendar, calendarViews } from "@/components/plugins/calendar";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const timeZone = "Europe/Zurich";

export const Route = createFileRoute("/calendar")({
  head: () =>
    showroomHead({
      title: "Calendar plugin demo",
      description: "Browse a sample team schedule in year, month, week, day and list views.",
      path: "/calendar",
    }),
  validateSearch: z.object({
    date: z.iso.date().optional().catch(undefined),
    view: z.enum(calendarViews).optional().catch(undefined),
  }),
  loader: () => Temporal.Now.plainDateISO(timeZone).toString(),
  component: CalendarExample,
});

function CalendarExample() {
  const today = Route.useLoaderData();
  const { view = "week", date = today } = Route.useSearch();
  const navigate = Route.useNavigate();
  const day = Temporal.PlainDate.from(today);
  function meeting(title: string, offset: number, hour: number) {
    const start = day.add({ days: offset }).toZonedDateTime({ timeZone, plainTime: { hour } });
    return {
      id: title,
      title,
      start: start.toInstant().toString(),
      end: start.add({ hours: 1 }).toInstant().toString(),
    };
  }
  const events = [
    meeting("Project planning", -1, 11),
    meeting("Team meeting", 0, 9),
    meeting("Design review", 0, 14),
    meeting("Workshop", 1, 10),
  ];
  return (
    <ShowroomPreview>
      <ShowroomIntro title="Calendar" headingId="factory-calendar-title">
        Explore the team schedule in Zurich time. Select a date in Year to open Day.
      </ShowroomIntro>
      <LivePreview title="Calendar" labelledBy="factory-calendar-title" item="@forge/calendar">
        <Calendar
          className="border-0"
          state={{ view, date }}
          events={events}
          timeZone={timeZone}
          onStateChange={(next) =>
            void navigate({
              search: (previous) => ({
                ...previous,
                view: next.view === "week" ? undefined : next.view,
                date: next.date === today ? undefined : next.date,
              }),
              hash: true,
              resetScroll: false,
            })
          }
        />
      </LivePreview>
    </ShowroomPreview>
  );
}
