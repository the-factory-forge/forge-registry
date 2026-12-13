import { createFileRoute } from "@tanstack/react-router";

import { InterventionsPreview } from "@/showroom/interventions-preview";
import { showroomHead } from "@/showroom/seo";
export const Route = createFileRoute("/interventions")({
  head: () =>
    showroomHead({
      title: "Interventions plugin demo",
      description:
        "Plan field visits, select participants and prepare calendar invitations with host-owned delivery.",
      path: "/interventions",
    }),
  component: InterventionsPreview,
});
