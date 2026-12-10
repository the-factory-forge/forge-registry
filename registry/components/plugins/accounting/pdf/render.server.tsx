import { renderToBuffer } from "@react-pdf/renderer";

import type { InvoiceLabels } from "@/components/plugins/accounting/invoices/labels";
import type { IssuedInvoice } from "@/components/plugins/accounting/invoices/model";
import type { OfferLabels } from "@/components/plugins/accounting/offers/labels";
import type { IssuedOffer } from "@/components/plugins/accounting/offers/model";
import { OfferDocument, InvoiceDocument } from "@/components/plugins/accounting/pdf/document";
export function renderOfferPdf(issued: IssuedOffer, labels?: Partial<OfferLabels>, logo?: string) {
  return renderToBuffer(<OfferDocument offer={issued} labels={labels} logo={logo} />);
}

export function renderInvoicePdf(
  invoice: IssuedInvoice,
  labels?: Partial<InvoiceLabels>,
  logo?: string,
  options?: { draft?: boolean },
) {
  return renderToBuffer(
    <InvoiceDocument invoice={invoice} labels={labels} logo={logo} draft={options?.draft} />,
  );
}
