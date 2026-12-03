import {
  offerEditorLabels,
  offerLabels,
  documentLabels,
} from "@/components/plugins/accounting/offers/labels";
export const invoiceLabels = {
  ...documentLabels,
  cancel: offerEditorLabels.cancel,
  close: offerEditorLabels.close,
  confirmDelete: offerEditorLabels.confirmDelete,
  deleting: offerEditorLabels.deleting,
  reorderLine: offerEditorLabels.reorderLine,
  invoices: "Invoices",
  newInvoice: "New invoice",
  date: "Invoice date",
  dueDate: "Due date",
  back: "Invoices",
  editing: "Edit invoice",
  issued: "Invoice",
  draft: "Draft",
  open: "Open",
  partial: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
  search: "Search invoices",
  empty: "No invoices found.",
  loading: "Loading invoices…",
  invalid: "Check the required fields, amounts and due date.",
  saved: "Invoice saved.",
  failed: "Action failed. Review the invoice and try again.",
  updated: "Invoice updated.",
  deleteInvoice: "Delete invoice",
  deleteDescription: (number: string) =>
    `Delete invoice ${number}, its PDF and all recorded payments?`,
  deleted: "Invoice deleted.",
  invoiceTotal: "Invoice total",
  received: "Payments received",
  outstanding: "Outstanding",
  sections: "Invoice sections",
  payments: "Payments",
  paymentDate: "Payment date",
  amount: "Amount",
  payment: "payment",
  settled: "Settled",
  addPayment: "Add payment",
  editPayment: "Edit payment",
  removePayment: "Remove payment",
  paymentRemoved: "Payment removed.",
  noPayments: "No payments recorded.",
  paymentError: "Enter a valid date and a positive amount within the invoice balance.",
  confirmRemovePayment: (amount: string) => `Remove the payment of ${amount}?`,
  saveChanges: "Save changes",
  createInvoice: "Create invoice",
  openInvoice: "Open invoice",
};
export type InvoiceLabels = Omit<typeof invoiceLabels, "globalDiscount"> & {
  globalDiscount?: string;
};

/** Map invoice terminology to the labels used by the shared document controls. */
export function invoiceDocumentLabels(labels: InvoiceLabels) {
  return {
    ...offerLabels,
    ...labels,
    offers: labels.invoices,
    newOffer: labels.newInvoice,
    validUntil: labels.dueDate,
    deleteOffer: labels.deleteInvoice,
  };
}
