import { PDFDocument } from "pdf-lib";
import PDFKit from "pdfkit";
import { SwissQRBill } from "swissqrbill/pdf";
import {
  isIBANValid,
  isQRIBAN,
  isQRReferenceValid,
  isSCORReferenceValid,
  mm2pt,
} from "swissqrbill/utils";
import { z } from "zod";

import type { InvoiceLabels } from "@/components/plugins/accounting/invoices/labels";
import {
  formatInvoiceNumber,
  type IssuedInvoice,
} from "@/components/plugins/accounting/invoices/model";
import { renderInvoicePdf } from "@/components/plugins/accounting/pdf/render.server";
import { documentTotals } from "@/components/plugins/accounting/pricing";

const printable = (value: string) =>
  Array.from(value).every(
    (character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127,
  );
const field = (length: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(length)
    .refine(printable, "Address must not contain control characters");
export const swissQrAddressSchema = z.object({
  name: field(70),
  address: field(70),
  buildingNumber: z
    .string()
    .trim()
    .max(16)
    .refine(printable, "Address must not contain control characters")
    .optional(),
  zip: field(16),
  city: field(35),
  country: z.enum(["CH", "LI"]),
});
const compact = z.string().transform((value) => value.replaceAll(/\s/g, "").toUpperCase());
export const swissQrPaymentSchema = z
  .object({
    scheme: z.literal("swiss-qr-v1"),
    creditor: swissQrAddressSchema.extend({
      account: compact.pipe(
        z
          .string()
          .regex(/^(CH|LI)[A-Z0-9]{19}$/)
          .refine(isIBANValid, "Invalid IBAN checksum"),
      ),
    }),
    debtor: swissQrAddressSchema,
    reference: compact.pipe(z.string().max(27)).optional(),
  })
  .superRefine(({ creditor, reference }, ctx) => {
    const valid = isQRIBAN(creditor.account)
      ? !!reference && isQRReferenceValid(reference)
      : !reference || isSCORReferenceValid(reference);
    if (!valid)
      ctx.addIssue({
        code: "custom",
        path: ["reference"],
        message: "Invalid reference or incompatible IBAN/reference type",
      });
  });
export type SwissQrPayment = z.output<typeof swissQrPaymentSchema>;

export function validateSwissQrPayment(input: unknown, currency: string, amountMinor: number) {
  z.literal("CHF").parse(currency);
  z.int().positive().max(99_999_999_999).parse(amountMinor);
  return swissQrPaymentSchema.parse(input);
}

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
    { language, fontName: "Helvetica", outlines: true },
  );
  const pdf = new PDFKit({
    size: [mm2pt(210), mm2pt(297)],
    margin: 0,
    info: { CreationDate: new Date(invoice.issuedAt) },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  pdf
    .font("Helvetica-Bold")
    .fontSize(16)
    .text(formatInvoiceNumber(invoice.number), mm2pt(15), mm2pt(20));
  pdf
    .font("Helvetica")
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
