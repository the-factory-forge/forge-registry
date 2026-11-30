import { DocumentEditor, type OfferEditorProps } from "@/components/plugins/accounting/editor";
import {
  invoiceDocumentLabels,
  invoiceLabels,
  type InvoiceLabels,
} from "@/components/plugins/accounting/invoices/labels";
import {
  formatInvoiceNumber,
  invoiceInput,
  invoiceEditorValues,
  newInvoiceInput,
  type Invoice,
  type InvoiceInput,
} from "@/components/plugins/accounting/invoices/model";
export interface InvoiceEditorProps extends Omit<OfferEditorProps, "offer" | "onSave" | "labels"> {
  invoice?: Invoice;
  onSave: (customerId: string, input: InvoiceInput, version?: number) => Promise<void>;
  labels?: Partial<InvoiceLabels>;
}
export function InvoiceEditor({
  invoice,
  onSave,
  labels,
  customers,
  ...props
}: InvoiceEditorProps) {
  const l = { ...invoiceLabels, ...labels };
  const recipient = invoice?.issued?.recipient;
  return (
    <DocumentEditor
      {...props}
      key={invoice?.id ?? props.customerId ?? "new"}
      customers={recipient ? [recipient] : customers}
      sender={invoice?.issued ?? props.sender}
      labels={{ ...invoiceDocumentLabels(l), save: invoice?.issued ? l.saveChanges : l.save }}
      formatNumber={formatInvoiceNumber}
      defaultValues={invoiceEditorValues(invoice?.content ?? newInvoiceInput(props.today))}
      record={invoice}
      onSave={(owner, content, version) => onSave(owner, invoiceInput(content), version)}
    />
  );
}
