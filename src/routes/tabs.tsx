import { createFileRoute, useRouter } from "@tanstack/react-router";
import { z } from "zod";

import { Tabs, type TabsItem } from "@/components/tabs";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const sections = [
  { value: "overview", label: "Overview", content: "Project summary and contact details." },
  { value: "visits", label: "Visits", indicator: { count: 0 }, content: "No visits scheduled." },
  {
    value: "report",
    label: "Report",
    indicator: { tone: "neutral", label: "Not started" },
    content: "The report is awaiting a first draft.",
  },
  {
    value: "services",
    label: "Services",
    indicator: { tone: "neutral", label: "Not reviewed" },
    content: "No services reviewed yet.",
  },
  {
    value: "delivery",
    label: "Client delivery",
    indicator: { tone: "neutral", label: "Not sent" },
    content: "No documents sent to the client.",
  },
  { value: "documents", label: "Documents", content: "No documents attached." },
] as const satisfies readonly (Omit<TabsItem, "href"> & { content: string })[];

function TabsExample() {
  const router = useRouter();
  const { section } = Route.useSearch();
  const active = sections.find((item) => item.value === section) ?? sections[0];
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
      <ShowroomIntro title="Tabs">
        Project sections with visit counts and progress indicators.
      </ShowroomIntro>
      <Tabs
        items={items}
        value={active.value}
        label="Project sections"
        linkComponent={ShowroomLink}
      />
      <section aria-label={active.label} className="py-4 text-sm">
        {active.content}
      </section>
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
