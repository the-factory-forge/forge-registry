"use client";
import { Tabs } from "@base-ui/react/tabs";
import { CheckIcon, PencilIcon, SendIcon } from "lucide-react";
import { useId, type ComponentType, type ReactNode } from "react";

import { BackLink, PageBreadcrumb } from "@/components/back-link";
import { Button } from "@/components/buttons";
import {
  ContentSidebarLayout,
  ContentSidebarHeader,
  contentSidebarBelowHeaderClass,
  contentSidebarCardClass,
  contentSidebarDetailClass,
} from "@/components/layouts/content-sidebar-layout";
import { Link, type LinkProps } from "@/components/link";
import { AccountingLineTable } from "@/components/plugins/accounting/editor";
import {
  invoiceDocumentLabels,
  invoiceLabels,
  type InvoiceLabels,
} from "@/components/plugins/accounting/invoices/labels";
import { InvoiceBadge } from "@/components/plugins/accounting/invoices/list";
import {
  formatInvoiceNumber,
  invoiceBalance,
  type Invoice,
} from "@/components/plugins/accounting/invoices/model";
import {
  InvoicePayments,
  type PaymentActions,
} from "@/components/plugins/accounting/invoices/payments";
import {
  recipientAddressLines,
  type OfferRecipient,
} from "@/components/plugins/accounting/offers/model";
import {
  documentTotals,
  lineAmounts,
  moneyFormatter,
} from "@/components/plugins/accounting/pricing";
import {
  AccountingActionSection,
  AccountingPdfActions,
} from "@/components/plugins/accounting/sidebar-actions";
import { Feedback, useCustomerAction } from "@/components/plugins/customers/ui";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { destructiveActionClass } from "@/components/utils/destructive-action";
import { buttonClass } from "@/components/utils/table-controls";
import { tablePanelClass, tableCellClass, tableRowClass } from "@/components/utils/table-styles";
import { viewPreferenceKey } from "@/components/utils/view-preference";
export type InvoiceDetailSection = "lines" | "payments";

export interface InvoiceDetailProps extends PaymentActions {
  section?: InvoiceDetailSection;
  onSectionChange?: (section: InvoiceDetailSection) => void;
  invoice: Invoice;
  customer: OfferRecipient;
  locale: string;
  today: string;
  backHref: string;
  customerHref: string;
  editHref?: string;
  pdfHref?: string;
  onGeneratePdf?: () => Promise<Blob>;
  pdfLoading?: boolean;
  pdfFallback?: ReactNode;
  onIssue?: (version: number) => Promise<void>;
  onSend?: (token: string) => Promise<void>;
  onDelete?: (id: string, version: number) => Promise<void>;
  labels?: Partial<InvoiceLabels>;
  linkComponent?: ComponentType<LinkProps>;
}
export function InvoiceDetail(props: InvoiceDetailProps) {
  return (
    <Tabs.Root
      key={props.invoice.id}
      className={contentSidebarDetailClass + " space-y-4"}
      defaultValue="lines"
      value={props.section === "payments" && !props.invoice.issued ? "lines" : props.section}
      onValueChange={(section) => {
        if (section === "lines" || section === "payments") props.onSectionChange?.(section);
      }}
    >
      <InvoiceContent {...props} />
    </Tabs.Root>
  );
}
function InvoiceContent({
  invoice,
  customer,
  locale,
  today,
  backHref,
  customerHref,
  editHref,
  pdfHref,
  onGeneratePdf,
  pdfLoading,
  pdfFallback,
  onIssue,
  onSend,
  onDelete,
  onSavePayment,
  onRemovePayment,
  labels,
  linkComponent: A = Link,
}: InvoiceDetailProps) {
  const l = { ...invoiceLabels, ...labels },
    panelId = `factory-invoice-actions-${useId()}`;
  const action = useCustomerAction(l.failed, invoice.id);
  const deletion = useRecordDeletion({
    items: [invoice],
    scope: invoice.id,
    getName: (i) => formatInvoiceNumber(i.number),
    onDelete: onDelete ? (id) => onDelete(id, invoice.version) : undefined,
    label: l.deleteInvoice,
    labels: { ...l, pending: l.deleting, actionError: l.failed },
    disabled: action.pending,
  });
  const pending = action.pending || deletion.pending;
  const { issued, content } = invoice;
  const balance = invoiceBalance(invoice);
  const total = documentTotals(content.lines, invoice.currency);
  const { format: money, formatAmount } = moneyFormatter(invoice.currency, locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const recordSettlement = issued && onSavePayment;
  const hasActionRows = !!(editHref || recordSettlement || (!issued && onIssue));
  const hasActions = hasActionRows || !!onDelete;
  const sent = !!issued && !!invoice.sentAt;
  const hasPdf =
    issued && !!(onGeneratePdf || pdfHref || pdfLoading || pdfFallback || onSend || sent);
  const hasPanel = hasActions || hasPdf;
  return (
    <ContentSidebarLayout
      className={contentSidebarBelowHeaderClass}
      defaultOpen
      preferenceKey={viewPreferenceKey("invoices", "detail", "actions")}
      renderHeader={(open, setOpen) => (
        <>
          <ContentSidebarHeader
            toggle={
              hasPanel
                ? {
                    label: l.actions,
                    open,
                    onOpenChange: setOpen,
                    "aria-controls": open ? panelId : undefined,
                  }
                : undefined
            }
          >
            <PageBreadcrumb
              backLink={
                <BackLink href={backHref} linkComponent={A} className="md:min-h-8">
                  {l.back}
                </BackLink>
              }
            >
              <h1 className="font-semibold">{formatInvoiceNumber(invoice.number)}</h1>
            </PageBreadcrumb>
            <div className="ms-auto flex items-center">
              <InvoiceBadge status={balance.status} labels={l} />
            </div>
          </ContentSidebarHeader>
          <Tabs.List aria-label={l.sections} className="flex gap-4 border-b border-border">
            {(["lines", "payments"] as const).map((section) => (
              <Tabs.Tab
                key={section}
                value={section}
                disabled={section === "payments" && !issued}
                className="min-h-10 cursor-pointer border-b-2 border-transparent px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-active:border-primary data-active:text-primary"
              >
                {l[section]}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </>
      )}
      sidebar={
        hasPanel ? (
          <aside
            id={panelId}
            aria-labelledby={panelId + (hasActions ? "-actions" : "-pdf")}
            className={contentSidebarCardClass}
          >
            {hasActions && (
              <AccountingActionSection
                headingId={panelId + "-actions"}
                title={l.actions}
                headerAction={
                  onDelete && (
                    <RecordDeleteButton
                      label={l.deleteInvoice}
                      className={destructiveActionClass}
                      disabled={pending}
                      onClick={(event) => deletion.open(invoice.id, event.currentTarget)}
                    />
                  )
                }
              >
                {hasActionRows && (
                  <>
                    {editHref && (
                      <A className={buttonClass} href={editHref}>
                        <PencilIcon aria-hidden="true" />
                        {l.edit}
                      </A>
                    )}
                    {recordSettlement && (
                      <Button
                        variant="secondary"
                        disabled={pending || balance.outstanding <= 0}
                        onClick={() =>
                          void action.run(
                            () =>
                              recordSettlement(invoice.version, null, {
                                date: today,
                                amountMinor: balance.outstanding,
                              }),
                            l.updated,
                          )
                        }
                      >
                        <CheckIcon aria-hidden="true" />
                        {l.settled}
                      </Button>
                    )}
                    {!issued && onIssue && (
                      <Button
                        variant="primary"
                        disabled={pending || !content.lines.length}
                        onClick={() => void action.run(() => onIssue(invoice.version), l.updated)}
                      >
                        <SendIcon aria-hidden="true" />
                        {l.issue}
                      </Button>
                    )}
                  </>
                )}
              </AccountingActionSection>
            )}
            {hasPdf && (
              <AccountingPdfActions
                headingId={panelId + "-pdf"}
                labels={l}
                key={issued.token}
                onGeneratePdf={onGeneratePdf}
                pdfHref={pdfHref}
                pdfLoading={pdfLoading}
                pdfFallback={pdfFallback}
                filename={formatInvoiceNumber(invoice.number) + ".pdf"}
                sent={sent}
                pending={pending}
                onSend={onSend ? () => action.run(() => onSend(issued.token), l.sent) : undefined}
              />
            )}
            {action.feedback && (
              <div className="mt-3">
                <Feedback feedback={action.feedback} />
              </div>
            )}
          </aside>
        ) : undefined
      }
    >
      <article className={tablePanelClass + " min-w-0 space-y-5"}>
        <header>
          <h2 className="text-xl font-semibold">{content.title}</h2>
          <A href={customerHref} className="underline">
            {recipientAddressLines(customer)[0]}
          </A>
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {[
              [l.date, content.date],
              [l.dueDate, content.dueDate],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </header>
        <dl className="grid gap-3 border-y border-border py-3 sm:grid-cols-3">
          {(
            [
              [l.invoiceTotal, balance.gross, "text-card-foreground"],
              [l.received, balance.paid, "text-status-success-foreground"],
              [l.outstanding, balance.outstanding, "text-status-pending-foreground"],
            ] as const
          ).map(([label, amount, color]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className={`font-semibold tabular-nums ${color}`}>{money(amount)}</dd>
            </div>
          ))}
        </dl>
        <Tabs.Panel value="lines" className="min-w-0 space-y-5">
          <AccountingLineTable
            labels={invoiceDocumentLabels(l)}
            totals={total}
            money={money}
            currency={invoice.currency}
          >
            {content.lines.map((line, i) => (
              <tr className={tableRowClass} key={i}>
                <td className={tableCellClass}>{i + 1}</td>
                <th scope="row" className={tableCellClass + " text-start whitespace-pre-line"}>
                  {line.description}
                </th>
                {[
                  decimal.format(line.quantityMilli / 1000) + " " + line.unit,
                  formatAmount(line.priceMinor),
                  decimal.format(line.discountBps / 100) + "%",
                  decimal.format(line.taxBps / 100) + "%",
                  formatAmount(lineAmounts(line).net),
                ].map((value, j) => (
                  <td className={tableCellClass + " text-end tabular-nums"} key={j}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </AccountingLineTable>
          {(["terms", "notes"] as const).map(
            (key) =>
              content[key] && (
                <section key={key}>
                  <h2 className="font-semibold">{l[key]}</h2>
                  <p className="whitespace-pre-line">{content[key]}</p>
                </section>
              ),
          )}
        </Tabs.Panel>
        {issued && (
          <Tabs.Panel value="payments" keepMounted className="min-w-0 data-hidden:hidden">
            <InvoicePayments
              invoice={invoice}
              today={today}
              locale={locale}
              labels={l}
              onSavePayment={onSavePayment}
              onRemovePayment={onRemovePayment}
            />
          </Tabs.Panel>
        )}
      </article>
      {deletion.dialog}
    </ContentSidebarLayout>
  );
}
