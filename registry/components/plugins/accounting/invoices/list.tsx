import {
  AccountingDirectory,
  type DirectoryControls,
} from "@/components/plugins/accounting/directory";
import {
  invoiceDocumentLabels,
  invoiceLabels,
  type InvoiceLabels,
} from "@/components/plugins/accounting/invoices/labels";
import {
  invoiceFilters,
  invoiceStatuses,
  invoiceDefaultSort,
  invoiceSortFields,
  formatInvoiceNumber,
  type InvoiceRow,
  type InvoiceStatus,
} from "@/components/plugins/accounting/invoices/model";
import { StatusBadge } from "@/components/plugins/customers/ui";
const colors = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-status-info text-status-info-foreground",
  partial: "bg-status-pending text-status-pending-foreground",
  paid: "bg-status-success text-status-success-foreground",
  overdue: "bg-status-canceled text-status-canceled-foreground",
};
export function InvoiceBadge({ status, labels }: { status: InvoiceStatus; labels: InvoiceLabels }) {
  return (
    <StatusBadge
      value={status}
      options={invoiceStatuses.map((value) => ({ value, label: labels[value] }))}
      label={labels.status}
      className={colors[status]}
      successMessage=""
      errorMessage=""
    />
  );
}
export interface InvoicesListProps extends DirectoryControls<
  (typeof invoiceFilters)[number],
  (typeof invoiceSortFields)[number]
> {
  rows: readonly InvoiceRow[];
  getInvoiceHref: (id: string) => string;
  labels?: Partial<InvoiceLabels>;
}
export function InvoicesList(props: InvoicesListProps) {
  const l = { ...invoiceLabels, ...props.labels };
  return (
    <AccountingDirectory
      {...props}
      rows={props.rows.map((row) => ({ ...row, validUntil: row.dueDate }))}
      labels={invoiceDocumentLabels(l)}
      directoryKey="invoices"
      getDocumentHref={props.getInvoiceHref}
      formatNumber={formatInvoiceNumber}
      options={invoiceFilters.map((value) => ({
        value,
        label: l[value],
        className: colors[value],
      }))}
      badge={(status) => status !== "overdue" && <InvoiceBadge status={status} labels={l} />}
      defaultSort={invoiceDefaultSort}
      sortFields={invoiceSortFields}
      endDateField="dueDate"
      fieldLabels={l}
      showOutstanding
    />
  );
}
