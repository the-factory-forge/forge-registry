import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/attachments/lightbox")({
  beforeLoad: () => {
    throw redirect({ to: "/attachments", replace: true, statusCode: 301 });
  },
});
