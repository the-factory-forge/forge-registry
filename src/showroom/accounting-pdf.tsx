import { pdf } from "@react-pdf/renderer";

import type { IssuedInvoice } from "@/components/plugins/accounting/invoices/model";
import type { IssuedOffer, OfferRecipient } from "@/components/plugins/accounting/offers/model";
import { InvoiceDocument, OfferDocument } from "@/components/plugins/accounting/pdf/document";

const logo = "/showroom/offers/sender-logo.png";

export function offerPdf(issued: IssuedOffer, recipient: OfferRecipient) {
  return pdf(<OfferDocument offer={{ ...issued, recipient }} logo={logo} />).toBlob();
}

export function invoicePdf(issued: IssuedInvoice, recipient: OfferRecipient) {
  return pdf(<InvoiceDocument invoice={{ ...issued, recipient }} logo={logo} />).toBlob();
}
