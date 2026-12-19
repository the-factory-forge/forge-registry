import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { PushSettingsControl } from "@/components/core/web-push/client";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

function NotificationsExample() {
  const [enabled, setEnabled] = useState(false);
  return (
    <ShowroomPreview width="narrow">
      <ShowroomIntro title="Notifications">
        Try turning push notifications on and off. This preview leaves browser permissions
        unchanged.
      </ShowroomIntro>
      <LivePreview title="Push notifications" item="@forge/web-push">
        <div className="p-4 sm:px-8">
          <PushSettingsControl
            locale="en"
            state={enabled ? "on" : "off"}
            onAction={() => setEnabled(!enabled)}
          />
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/notifications")({
  head: () =>
    showroomHead({
      title: "Notifications",
      description: "Preview device push notification settings without subscribing.",
      path: "/notifications",
    }),
  component: NotificationsExample,
});
