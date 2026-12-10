import { PDFDocument } from "pdf-lib";
import PDFKit from "pdfkit";
import { SwissQRBill } from "swissqrbill/pdf";
import { mm2pt } from "swissqrbill/utils";

import { validateSwissQrPayment } from "@/components/connectors/accounting-swiss-qr/schema";
export * from "@/components/connectors/accounting-swiss-qr/schema";

import type { InvoiceLabels } from "@/components/plugins/accounting/invoices/labels";
import {
  formatInvoiceNumber,
  type IssuedInvoice,
} from "@/components/plugins/accounting/invoices/model";
import {
  liberationSansRegular,
  liberationSansBold,
} from "@/components/plugins/accounting/pdf/fonts";
import { renderInvoicePdf } from "@/components/plugins/accounting/pdf/render.server";
import { documentTotals } from "@/components/plugins/accounting/pricing";

/** The host archives these final bytes; later settings must never replace invoice.payment. */
export async function renderSwissQrInvoice(
  invoice: IssuedInvoice,
  labels?: Partial<InvoiceLabels>,
  logo?: string,
) {
  const total =
    invoice.totals ??
    documentTotals(invoice.content.lines, invoice.currency, invoice.content.pricing);
  const payment = validateSwissQrPayment(invoice.payment, invoice.currency, total.gross);
  const language =
    ({ fr: "FR", de: "DE", it: "IT", rm: "RM" } as const)[
      invoice.locale.split("-")[0] as "fr" | "de" | "it" | "rm"
    ] ?? "EN";
  const bill = new SwissQRBill(
    {
      creditor: payment.creditor,
      debtor: payment.debtor,
      reference: payment.reference || undefined,
      currency: "CHF",
      amount: total.gross / 100,
      message: formatInvoiceNumber(invoice.number),
    },
    { language, fontName: "Liberation Sans", outlines: true },
  );
  const pdf = new PDFKit({
    size: [mm2pt(210), mm2pt(297)],
    margin: 0,
    info: { CreationDate: new Date(invoice.issuedAt) },
  });
  pdf.registerFont("Liberation Sans", Buffer.from(liberationSansRegular, "base64"));
  pdf.registerFont("Liberation Sans-Bold", Buffer.from(liberationSansBold, "base64"));
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  pdf
    .font("Liberation Sans-Bold")
    .fontSize(16)
    .text(formatInvoiceNumber(invoice.number), mm2pt(15), mm2pt(20));
  pdf
    .font("Liberation Sans")
    .fontSize(12)
    .text(invoice.content.title, mm2pt(15), mm2pt(31), { width: mm2pt(180) });
  bill.attachTo(pdf, 0, mm2pt(192));
  pdf.end();
  const [body, sheet] = await Promise.all([renderInvoicePdf(invoice, labels, logo), finished]);
  const combined = await PDFDocument.load(body);
  const paymentPdf = await PDFDocument.load(sheet);
  for (const page of await combined.copyPages(paymentPdf, paymentPdf.getPageIndices()))
    combined.addPage(page);
  return Buffer.from(await combined.save());
}
