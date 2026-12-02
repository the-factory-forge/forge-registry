import { Accounting } from "@/components/plugins/accounting";
import { InvoicesPreview, InvoicesDirectory } from "@/showroom/accounting/invoices-preview";
import { OffersPreview, OffersDirectory } from "@/showroom/accounting/offers-preview";
import { ShowroomLink, useShowroomParams } from "@/showroom/routing";
export function AccountingPreviewDirectory({
  customerId,
  section,
}: {
  customerId?: string;
  section: "offers" | "invoices";
}) {
  const { locale } = useShowroomParams();
  const base = "/" + locale + (customerId ? "/customers/" + customerId : "") + "/accounting";
  return (
    <Accounting
      section={section}
      hrefs={{ offers: base + "/offers", invoices: base + "/invoices" }}
      linkComponent={ShowroomLink}
    >
      {section === "offers" ? (
        <OffersDirectory customerId={customerId} />
      ) : (
        <InvoicesDirectory customerId={customerId} />
      )}
    </Accounting>
  );
}
export function AccountingPreview() {
  const { segments } = useShowroomParams();
  const [section = "offers", id] = segments;
  if (section !== "offers" && section !== "invoices") return <p>Accounting page not found.</p>;
  if (!id)
    return (
      <div className="showroom-page">
        <h1 className="mb-4 text-2xl font-semibold">Accounting</h1>
        <AccountingPreviewDirectory section={section} />
      </div>
    );
  return section === "offers" ? <OffersPreview /> : <InvoicesPreview />;
}
