import { createFileRoute } from "@tanstack/react-router";

import { AccountingPreview } from "@/showroom/accounting/accounting-preview";
import { PluginPreviewFrame } from "@/showroom/plugins-preview";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
export const Route = createFileRoute("/_plugins/$locale/accounting/$")({
  head: ({ match, params }) =>
    showroomHead({
      title: "Accounting",
      description: "Manage customer offers, invoices, payments and printable PDFs.",
      path: match.pathname,
      noIndex: !!params._splat,
    }),
  component: PreviewRoute,
});

function PreviewRoute() {
  const { locale, _splat } = Route.useParams();
  const base = `/${locale}/accounting`;
  return (
    <PluginPreviewFrame
      navigation={
        <div>
          <h3 id="factory-preview-accounting-heading" className="font-semibold">
            Accounting
          </h3>
          <ul aria-labelledby="factory-preview-accounting-heading" className="mt-2 grid gap-2 ps-4">
            <li>
              <ShowroomLink href={`${base}/offers`} aria-current={!_splat ? "page" : undefined}>
                Offers
              </ShowroomLink>
            </li>
            <li>
              <ShowroomLink href={`${base}/invoices`}>Invoices</ShowroomLink>
            </li>
          </ul>
        </div>
      }
    >
      <AccountingPreview />
    </PluginPreviewFrame>
  );
}
