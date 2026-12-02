import { createFileRoute } from "@tanstack/react-router";

import { AccountingPreview } from "@/showroom/accounting/accounting-preview";
import { showroomHead } from "@/showroom/seo";
export const Route = createFileRoute("/_plugins/$locale/accounting/$")({
  head: ({ match, params }) =>
    showroomHead({
      title: "Accounting",
      description: "Manage customer offers, invoices, payments and printable PDFs.",
      path: match.pathname,
      noIndex: !!params._splat,
    }),
  component: AccountingPreview,
});
