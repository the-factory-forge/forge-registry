import { createFileRoute, useRouter } from "@tanstack/react-router";
import { z } from "zod";

import { Tabs, type TabsItem } from "@/components/tabs";
import { LivePreview } from "@/showroom/live-preview";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const headingId = "factory-tabs-title";

const sections: readonly (Omit<TabsItem, "href"> & { content?: string })[] = [
  { value: "overview", label: "Overview", content: "Project summary and contact details." },
  { value: "visits", label: "Visits", indicator: { count: 0 }, content: "No visits scheduled." },
  {
    value: "report",
    label: "Report",
    indicator: { tone: "neutral", label: "Not started" },
    content: "The report is awaiting a first draft.",
  },
  { value: "documents", label: "Documents", disabled: true },
];

function TabsExample() {
  const router = useRouter();
  const { section } = Route.useSearch();
  const active = sections.find((item) => item.value === section && !item.disabled) ?? sections[0];
  const items = sections.map((item) => ({
    ...item,
    href: router.buildLocation({
      to: "/tabs",
      search: (previous) => ({
        ...previous,
        section: item.value === "overview" ? undefined : item.value,
      }),
      hash: true,
    }).href,
  }));
  return (
    <ShowroomPreview>
      <ShowroomIntro title="Tabs" headingId={headingId}>
        Project sections with visit counts and progress indicators.
      </ShowroomIntro>
      <LivePreview labelledBy={headingId} title="Tabs" item="@forge/tabs">
        <div className="px-4 pt-4 sm:px-8">
          <Tabs
            items={items}
            value={active.value}
            label="Project sections"
            linkComponent={ShowroomLink}
          />
          <section aria-label={active.label} className="py-4 text-sm">
            {active.content}
          </section>
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/tabs")({
  validateSearch: z.object({ section: z.string().optional().catch(undefined) }),
  head: () =>
    showroomHead({
      title: "Tabs",
      description: "Underlined section links with counts and progress indicators.",
      path: "/tabs",
    }),
  component: TabsExample,
});
