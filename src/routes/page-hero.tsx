import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/page-hero")({
  beforeLoad: () => {
    throw redirect({
      to: "/headers",
      hash: "factory-page-header",
      replace: true,
      statusCode: 301,
    });
  },
});
