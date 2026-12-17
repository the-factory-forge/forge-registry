import { createFileRoute } from "@tanstack/react-router";

import { showroomHead } from "@/showroom/seo";
import { SettingsPreview } from "@/showroom/settings-preview";
export const Route = createFileRoute("/settings")({
  head: () =>
    showroomHead({
      title: "Settings plugin demo",
      description: "Edit company and billing details.",
      path: "/settings",
    }),
  component: () => <SettingsPreview />,
});
