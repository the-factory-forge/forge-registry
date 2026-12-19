import { pdf } from "@react-pdf/renderer";

import type { IssuedInvoice } from "@/components/plugins/accounting/invoices/model";
import {
  offerAddressee,
  type IssuedOffer,
  type OfferRecipient,
} from "@/components/plugins/accounting/offers/model";
import { InvoiceDocument, OfferDocument } from "@/components/plugins/accounting/pdf/document";

const logo = "/showroom/offers/sender-logo.png";

export function offerPdf(issued: IssuedOffer, recipient: OfferRecipient, draft = false) {
  return pdf(
    <OfferDocument
      draft={draft}
      offer={{ ...issued, recipient: offerAddressee(recipient, issued.content.address) }}
      logo={logo}
    />,
  ).toBlob();
}

export function invoicePdf(issued: IssuedInvoice, recipient: OfferRecipient, draft = false) {
  return pdf(
    <InvoiceDocument draft={draft} invoice={{ ...issued, recipient }} logo={logo} />,
  ).toBlob();
}
