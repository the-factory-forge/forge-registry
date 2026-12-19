import { z } from "zod";

import {
  directoryCustomer,
  emptyOffer,
  addressSchema,
  offerAddressee,
  recipientSnapshot,
  type Offer,
  type OfferInput,
  type OfferRecipient,
  type OfferSender,
} from "@/components/plugins/accounting/offers/model";
import {
  documentTotals,
  documentFields,
  type AccountingTotals,
} from "@/components/plugins/accounting/pricing";

export const invoiceInputSchema = documentFields
  .extend({ address: addressSchema.optional(), dueDate: z.iso.date() })
  .refine((value) => value.dueDate >= value.date, {
    path: ["dueDate"],
    message: "Due date precedes invoice date",
  });
export type InvoiceInput = z.output<typeof invoiceInputSchema>;
export const invoicePaymentSchema = z.object({
  date: z.iso.date(),
  amountMinor: z.int().positive(),
});
export type InvoicePaymentInput = z.output<typeof invoicePaymentSchema>;
export interface InvoicePayment extends InvoicePaymentInput {
  id: string;
}
export interface IssuedInvoice extends OfferSender {
  number: number;
  currency: string;
  locale: string;
  token: string;
  issuedAt: string;
  recipient: OfferRecipient;
  content: InvoiceInput;
  /** Absent on legacy invoices; never recalculate a new issued monetary snapshot. */
  totals?: AccountingTotals;
  /** Validated by the installed payment capability before issue. */
  payment?: Record<string, unknown>;
}
export interface Invoice {
  id: string;
  number: number;
  customerId: string;
  currency: string;
  version: number;
  sourceOfferId: string | null;
  content: InvoiceInput;
  issued: IssuedInvoice | null;
  sentAt: string | null;
  payments: InvoicePayment[];
}
export const invoiceStatuses = ["draft", "open", "partial", "paid"] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];
export const invoiceFilters = [...invoiceStatuses, "overdue"] as const;
export const invoiceSortFields = [
  "number",
  "title",
  "date",
  "dueDate",
  "status",
  "net",
  "gross",
  "outstanding",
] as const;
export const invoiceDefaultSort = { field: "number", direction: "desc" } as const;
export function formatInvoiceNumber(number: number) {
  return "INV-" + String(number).padStart(5, "0");
}
export function invoiceEditorValues({ dueDate, ...content }: InvoiceInput): OfferInput {
  return { ...content, validUntil: dueDate };
}
export function invoiceInput({ validUntil, ...content }: OfferInput): InvoiceInput {
  return { ...content, dueDate: validUntil };
}
export function newInvoiceInput(today: string, offer?: Offer): InvoiceInput {
  const due = new Date(z.iso.date().parse(today) + "T00:00:00Z");
  due.setUTCDate(due.getUTCDate() + 30);
  if (offer && (offer.status !== "accepted" || !offer.issued)) throw new Error("NOT_ACCEPTED");
  const source = offer?.issued?.content ?? emptyOffer(today);
  return {
    ...invoiceInput(source),
    lines: source.lines.map((line) => ({ ...line })),
    date: today,
    dueDate: due.toISOString().slice(0, 10),
  };
}
export function invoiceBalance(
  invoice: Pick<Invoice, "content" | "currency" | "payments" | "issued">,
) {
  const { net, gross } = invoiceTotals(invoice);
  const paid = invoice.payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  if (paid > gross) throw new Error("OVERPAYMENT");
  const outstanding = gross - paid;
  const status: InvoiceStatus = !invoice.issued
    ? "draft"
    : outstanding === 0
      ? "paid"
      : paid
        ? "partial"
        : "open";
  return { net, gross, paid, outstanding, status };
}
export function invoiceTotals(invoice: Pick<Invoice, "issued" | "content" | "currency">) {
  return (
    invoice.issued?.totals ??
    documentTotals(invoice.content.lines, invoice.currency, invoice.content.pricing)
  );
}
export function invoiceRow(invoice: Invoice, customer: OfferRecipient) {
  const recipient = invoice.issued?.recipient;
  return {
    id: invoice.id,
    number: invoice.number,
    customerId: invoice.customerId,
    ...directoryCustomer(
      customer.companyName?.trim() || customer.name,
      recipient?.companyName?.trim() || recipient?.name,
    ),
    title: invoice.content.title,
    date: invoice.content.date,
    dueDate: invoice.content.dueDate,
    currency: invoice.currency,
    ...invoiceBalance(invoice),
    sent: !!invoice.sentAt,
  };
}
export type InvoiceRow = ReturnType<typeof invoiceRow>;
export function overdueInvoice(
  row: Pick<InvoiceRow, "status" | "outstanding" | "dueDate">,
  today: string,
) {
  return row.status !== "draft" && row.outstanding > 0 && row.dueDate < today;
}
export function reviseInvoice(
  invoice: Invoice,
  input: unknown,
  issue?: OfferSender & {
    customer: OfferRecipient;
    locale: string;
    token: string;
    issuedAt: string;
    payment?: Record<string, unknown>;
  },
): Invoice {
  const content = invoiceInputSchema.parse(input);
  if (invoice.issued && !issue) throw new Error("ISSUED");
  let issued = invoice.issued;
  if (issue) {
    if (!content.lines.length || issue.customer.id !== invoice.customerId)
      throw new Error("INVALID");
    const { customer, ...metadata } = issue;
    const recipient = recipientSnapshot(offerAddressee(customer, content.address));
    if (issue.payment) {
      const debtor = invoice.issued?.recipient ?? customer;
      const fields = ["name", "companyName", "street", "addressComplement", "city"] as const;
      if (fields.some((field) => (recipient[field] ?? "") !== (debtor[field] ?? "")))
        throw new Error("RECIPIENT_PAYMENT_MISMATCH");
    }
    issued = {
      ...metadata,
      recipient,
      content,
      currency: invoice.currency,
      number: invoice.number,
      totals: documentTotals(content.lines, invoice.currency, content.pricing),
      ...(issue.payment ? { payment: structuredClone(issue.payment) } : {}),
    };
  }
  const next = { ...invoice, content, issued, version: invoice.version + 1, sentAt: null };
  invoiceBalance(next);
  return next;
}
export function changeInvoicePayment(
  invoice: Invoice,
  id: string,
  input: InvoicePaymentInput | null,
  operation: "add" | "edit" | "remove",
): Invoice {
  if (!invoice.issued) throw new Error("NOT_ISSUED");
  const existing = invoice.payments.some((entry) => entry.id === id);
  if (existing === (operation === "add")) throw new Error(existing ? "CONFLICT" : "NOT_FOUND");
  const updated = operation === "remove" ? null : { ...invoicePaymentSchema.parse(input), id };
  const payments =
    operation === "add"
      ? [...invoice.payments, updated!]
      : invoice.payments.flatMap((entry) =>
          entry.id === id ? (updated ? [updated] : []) : [entry],
        );
  const next = { ...invoice, payments, version: invoice.version + 1 };
  invoiceBalance(next);
  return next;
}
