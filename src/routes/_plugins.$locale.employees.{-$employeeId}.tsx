import { createFileRoute } from "@tanstack/react-router";

import { EmployeesPreview } from "@/showroom/employees-preview";
import { showroomHead } from "@/showroom/seo";
function Page() {
  const { locale, employeeId } = Route.useParams();
  const { tab } = Route.useSearch();
  return <EmployeesPreview locale={locale} employeeId={employeeId} activeTab={tab ?? "about"} />;
}

export const Route = createFileRoute("/_plugins/$locale/employees/{-$employeeId}")({
  validateSearch: (search: Record<string, unknown>): { tab?: "time" } => ({
    tab: search.tab === "time" ? "time" : undefined,
  }),
  head: ({ match, params }) =>
    showroomHead({
      title: params.employeeId ? "Edit employee demo" : "Employee management plugin demo",
      description:
        "Preview an admin-only React employee directory with mock users, create and edit forms, account deletion, and email verification reminders.",
      path: match.pathname,
      noIndex: Boolean(params.employeeId) || match.status !== "success",
    }),
  component: Page,
});
