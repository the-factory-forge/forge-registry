import {
  formatInvoiceNumber,
  type IssuedInvoice,
} from "@/components/plugins/accounting/invoices/model";
import { formatOfferNumber, type IssuedOffer } from "@/components/plugins/accounting/offers/model";
import { renderEmail, type MailingBrand } from "@/components/plugins/mailing";
import type { OutgoingEmail } from "@/components/plugins/mailing/resend.server";
type DocumentMailOptions<T> = {
  brand: MailingBrand;
  deliver: (email: OutgoingEmail) => Promise<void>;
  copy?: (offer: T) => { subject: string; message: string };
};
function documentMailer<T extends IssuedOffer | IssuedInvoice>(
  kind: "offer" | "invoice",
  formatNumber: (n: number) => string,
  options: DocumentMailOptions<T>,
) {
  return async (offer: T, pdf: Uint8Array) => {
    const { subject, message } = options.copy?.(offer) ?? {
      subject: offer.content.title,
      message: `Your ${kind} is attached as a PDF.`,
    };
    const body = await renderEmail({
      brand: options.brand,
      locale: offer.locale,
      heading: subject,
      preview: message,
      paragraphs: [message],
      details: [{ label: "Number", value: formatNumber(offer.number) }],
    });
    await options.deliver({
      id: kind + "/" + offer.token,
      to: offer.recipient.email,
      subject,
      ...body,
      attachments: [{ filename: kind + "-" + offer.number + ".pdf", content: pdf }],
    });
  };
}

export function createOfferMailer(options: DocumentMailOptions<IssuedOffer>) {
  return documentMailer("offer", formatOfferNumber, options);
}
export function createInvoiceMailer(options: DocumentMailOptions<IssuedInvoice>) {
  return documentMailer("invoice", formatInvoiceNumber, options);
}
