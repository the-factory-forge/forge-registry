"use client";
import { CheckIcon, PencilIcon, SendIcon } from "lucide-react";
import { useId, type ComponentType, type ReactNode } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button } from "@/components/buttons";
import { contentSidebarDetailClass } from "@/components/layouts/content-sidebar-layout";
import { Link, type LinkProps } from "@/components/link";
import { type Collaborator } from "@/components/plugins/accounting/editor";
import {
  invoiceDocumentLabels,
  invoiceLabels,
  type InvoiceLabels,
} from "@/components/plugins/accounting/invoices/labels";
import { InvoiceBadge } from "@/components/plugins/accounting/invoices/list";
import {
  formatInvoiceNumber,
  invoiceBalance,
  invoiceEditorValues,
  invoiceInput,
  type IssuedInvoice,
  type InvoiceInput,
  invoiceTotals,
  type Invoice,
} from "@/components/plugins/accounting/invoices/model";
import {
  InvoicePayments,
  type PaymentActions,
} from "@/components/plugins/accounting/invoices/payments";
import {
  useDocumentEditor,
  type OfferDetailProps,
} from "@/components/plugins/accounting/offers/detail";
import { offerEditorLabels } from "@/components/plugins/accounting/offers/labels";
import {
  offerAddressee,
  offerInputSchema,
  recipientAddressLines,
  type OfferRecipient,
} from "@/components/plugins/accounting/offers/model";
import { moneyFormatter } from "@/components/plugins/accounting/pricing";
import {
  DocumentMenu,
  AccountingActionSection,
  AccountingPdfActions,
} from "@/components/plugins/accounting/sidebar-actions";
import { Feedback, useCustomerAction } from "@/components/plugins/customers/ui";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { Tabs } from "@/components/tabs";
import { destructiveActionClass } from "@/components/utils/destructive-action";
import { buttonClass } from "@/components/utils/table-controls";
import { tablePanelClass } from "@/components/utils/table-styles";

export type InvoiceDetailSection = "lines" | "payments";

export interface InvoiceDetailProps extends PaymentActions {
  section?: InvoiceDetailSection;
  onSectionChange?: (section: InvoiceDetailSection) => void;
  invoice: Invoice;
  customer: OfferRecipient;
  collaborators?: readonly Collaborator[];
  locale: string;
  today: string;
  backHref: string;
  customerHref: string;
  editHref?: string;
  onSave?: (version: number, content: InvoiceInput) => Promise<void>;
  customers?: OfferDetailProps["customers"];
  renderProductPicker?: OfferDetailProps["renderProductPicker"];
  pdfHref?: string;
  sender?: OfferDetailProps["sender"];
  onGenerateDraftPdf?: (document: IssuedInvoice) => Promise<Blob>;
  onGeneratePdf?: () => Promise<Blob>;
  pdfLoading?: boolean;
  pdfFallback?: ReactNode;
  onIssue?: (version: number) => Promise<void>;
  onSend?: (token: string) => Promise<void>;
  onDelete?: (id: string, version: number) => Promise<void>;
  labels?: Partial<InvoiceLabels & typeof offerEditorLabels>;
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
  collaborators,
  customerHref,
  editHref,
  onSave,
  customers,
  renderProductPicker,
  pdfHref,
  sender,
  onGenerateDraftPdf,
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

  const { issued, content } = invoice;
  const balance = invoiceBalance(invoice);
  const total = invoiceTotals(invoice);
  const { format: money } = moneyFormatter(invoice.currency, locale);

  const recordSettlement = issued && onSavePayment;
  const owner = issued && !issued.content.address ? issued.recipient : customer;
  const { header, body, controls, draft, pending, values, pricing, parsed, setInvalid, totals } =
    useDocumentEditor({
      content: invoiceEditorValues(content),
      currency: invoice.currency,
      locale,
      version: invoice.version,
      customer: owner,
      customers:
        issued && !issued.content.address
          ? customers?.map((entry) => (entry.id === owner.id ? owner : entry))
          : customers,
      collaborators,
      renderProductPicker,
      onSave: onSave ? (version, input) => onSave(version, invoiceInput(input)) : undefined,
      labels: {
        ...offerEditorLabels,
        ...invoiceDocumentLabels(l),
        ...labels,
        validUntil: l.dueDate,
        save: l.saveChanges,
        saved: l.updated,
      },
      blocked: action.pending || deletion.pending,
      roundFinal: true,
      issuedTotals: total,
    });
  const hasActionRows = !!editHref && !onSave;
  const hasActions = hasActionRows || !!onDelete;
  const sent = !!issued && !!invoice.sentAt;
  const primarySend = !!onSend && !sent && balance.status === "open";
  const settlement = recordSettlement && balance.outstanding > 0 && (
    <Button
      variant={primarySend ? "outline" : "primary"}
      className={primarySend ? undefined : "font-bold"}
      disabled={pending}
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
  );

  return (
    <>
      <div className="flex items-center">
        <PageBreadcrumb
          backLink={
            <BreadcrumbLink href={backHref} linkComponent={A} className="md:min-h-8">
              {l.back}
            </BreadcrumbLink>
          }
        >
          <h1 className="font-semibold">{formatInvoiceNumber(invoice.number)}</h1>
        </PageBreadcrumb>
        <div className="ms-auto flex items-center">
          <InvoiceBadge status={balance.status} labels={l} />
        </div>
      </div>
      <Tabs.List aria-label={l.sections}>
        {(["lines", "payments"] as const).map((section) => (
          <Tabs.Tab key={section} value={section} disabled={section === "payments" && !issued}>
            {l[section]}
          </Tabs.Tab>
        ))}
      </Tabs.List>{" "}
      <article className={tablePanelClass + " min-w-0 space-y-5"}>
        {header(
          hasActions && (
            <DocumentMenu label={l.actions}>
              <A className="block truncate underline" href={customerHref}>
                {recipientAddressLines(customer)[0]}
              </A>
              {hasActions && (
                <AccountingActionSection
                  headingId={panelId + "-actions"}
                  title={l.actions}
                  headerAction={
                    onDelete && (
                      <RecordDeleteButton
                        label={l.deleteInvoice}
                        className={destructiveActionClass}
                        disabled={pending || !!draft}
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
                    </>
                  )}
                </AccountingActionSection>
              )}
            </DocumentMenu>
          ),
        )}
        <Tabs.Panel value="lines" className="min-w-0 space-y-5">
          {body}
        </Tabs.Panel>{" "}
        {issued && (
          <Tabs.Panel value="payments" keepMounted className="min-w-0 data-hidden:hidden">
            <InvoicePayments
              invoice={invoice}
              today={today}
              locale={locale}
              labels={l}
              onSavePayment={draft ? undefined : onSavePayment}
              onRemovePayment={draft ? undefined : onRemovePayment}
            />
          </Tabs.Panel>
        )}
        {!draft && (
          <dl className="grid gap-6 border-y border-border py-6 text-center sm:grid-cols-3 print:hidden">
            {(
              [
                [l.invoiceTotal, balance.gross, "text-card-foreground"],
                [l.received, balance.paid, "text-status-success-foreground"],
                [
                  l.outstanding,
                  balance.outstanding,
                  balance.outstanding
                    ? "text-status-pending-foreground"
                    : "text-status-success-foreground",
                ],
              ] as const
            ).map(([label, amount, color]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className={`font-semibold tabular-nums ${color}`}>{money(amount)}</dd>
              </div>
            ))}
          </dl>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="min-w-0 flex-1">
            {(!issued || draft) && onGenerateDraftPdf && (
              <AccountingPdfActions
                headingId={panelId + "-draft"}
                labels={l}
                filename={formatInvoiceNumber(invoice.number) + "-draft.pdf"}
                pending={pending}
                sent={false}
                onGeneratePdf={async () => {
                  const result = offerInputSchema.safeParse({ ...values, pricing, lines: parsed });
                  if (!result.success) {
                    setInvalid(true);
                    throw new Error("INVALID_DRAFT");
                  }
                  return onGenerateDraftPdf({
                    issuer: issued?.issuer ?? sender?.issuer ?? "",
                    issuerAddress: issued?.issuerAddress ?? sender?.issuerAddress,
                    number: invoice.number,
                    locale,
                    currency: invoice.currency,
                    token: "draft",
                    issuedAt: new Date().toISOString(),
                    content: invoiceInput(result.data),
                    totals,
                    recipient: offerAddressee(owner, result.data.address),
                  });
                }}
              />
            )}
            {issued && !draft && (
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
                sendBlocked={
                  issued.recipient.email?.trim()
                    ? undefined
                    : (labels?.emailHint ?? offerEditorLabels.emailHint)
                }
                primarySend={primarySend}
                beforeSend={primarySend && settlement}
                afterSend={!primarySend && settlement}
                onSend={onSend ? () => action.run(() => onSend(issued.token), l.sent) : undefined}
              />
            )}
            {action.feedback && (
              <div className="mt-3">
                <Feedback feedback={action.feedback} />
              </div>
            )}
          </div>
          {!issued && onIssue && (
            <Button
              variant="primary"
              disabled={pending || !!draft || !content.lines.length}
              onClick={() => void action.run(() => onIssue(invoice.version), l.updated)}
            >
              <SendIcon aria-hidden="true" />
              {l.issue}
            </Button>
          )}
        </footer>
        {controls}
      </article>
      {deletion.dialog}
    </>
  );
}
