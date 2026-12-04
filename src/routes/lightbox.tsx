import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/lightbox")({
  beforeLoad: () => {
    throw redirect({ to: "/attachments", replace: true, statusCode: 301 });
  },
});
