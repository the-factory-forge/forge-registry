import { createFileRoute, redirect } from "@tanstack/react-router";

import { monday } from "@/components/plugins/time-tracking/model";
import { notFoundHead, showroomHead } from "@/showroom/seo";
import { timeSearch, timeSection } from "@/showroom/time-routing";
import { TimePreview } from "@/showroom/time-tracking-preview";

const titles = {
  dashboard: "Team time dashboard",
  tracking: "Employee time tracking",
  vacations: "Vacations",
  "public-holidays": "Public holidays",
};
export const Route = createFileRoute("/_plugins/$locale/time/$")({
  validateSearch: timeSearch,
  beforeLoad: ({ params, search, location }) => {
    if (params._splat === "categories")
      throw redirect({
        to: "/categories",
        search: { lang: params.locale === "fr" ? "fr" : undefined },
        replace: true,
      });
    const section = timeSection(params._splat);
    if (params._splat !== section)
      throw redirect({
        to: "/$locale/time/$",
        params: { locale: params.locale, _splat: section },
        search,
        hash: location.hash,
        replace: true,
      });
  },
  head: ({ params, match }) =>
    match.status === "notFound"
      ? notFoundHead()
      : showroomHead({
          title: titles[timeSection(params._splat)],
          description: "Track project time, request vacation and browse public holidays.",
          path: match.pathname,
        }),
  component: Page,
});
function Page() {
  const { locale, _splat } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <TimePreview
      locale={locale}
      filters={search}
      onFiltersChange={(filters) =>
        void navigate({ search: (p) => ({ ...p, ...filters }), resetScroll: false, hash: true })
      }
      section={timeSection(_splat)}
      date={search.week}
      role={search.role ?? "employee"}
      employeeId={search.employee}
      onWeek={(week) =>
        void navigate({
          search: (p) => ({ ...p, week: monday(week) }),
          resetScroll: false,
          hash: true,
        })
      }
      onRole={(role) =>
        void navigate({
          search: (p) => ({
            ...p,
            role: role === "employee" ? undefined : role,
            employee: undefined,
          }),
          resetScroll: false,
          hash: true,
        })
      }
    />
  );
}
