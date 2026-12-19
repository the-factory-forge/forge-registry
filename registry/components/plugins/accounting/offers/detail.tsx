"use client";
import { SendIcon } from "lucide-react";
import { useId, useState, type ComponentType, type ReactNode } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button } from "@/components/buttons";
import { contentSidebarDetailClass } from "@/components/layouts/content-sidebar-layout";
import { Link, type LinkProps } from "@/components/link";
import {
  DocumentAddresses,
  changeDefaultTax,
  type Collaborator,
  AccountingLineTable,
} from "@/components/plugins/accounting/editor";
import { InlineOfferField } from "@/components/plugins/accounting/inline-field";
import {
  editLine,
  readLine,
  scaled,
  type AccountingLineDraft,
} from "@/components/plugins/accounting/line-draft";
import {
  offerEditorLabels,
  offerLabels,
  type OfferLabels,
} from "@/components/plugins/accounting/offers/labels";
import { OfferBadge } from "@/components/plugins/accounting/offers/list";
import {
  offerAddressee,
  type IssuedOffer,
  formatOfferNumber,
  moneyFormatter,
  documentTotals,
  offerInputSchema,
  accountingLineSchema,
  pricingPolicySchema,
  type OfferInput,
  type AccountingLine,
  type Offer,
  type OfferRecipient,
  type OfferSender,
} from "@/components/plugins/accounting/offers/model";
import { RecipientDialog } from "@/components/plugins/accounting/offers/recipient-dialog";
import {
  DocumentMenu,
  AccountingActionSection,
  AccountingPdfActions,
} from "@/components/plugins/accounting/sidebar-actions";
import { Feedback, useCustomerAction } from "@/components/plugins/customers/ui";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { cn } from "@/components/utils/cn";
import { destructiveActionClass } from "@/components/utils/destructive-action";
import { tablePanelClass } from "@/components/utils/table-styles";
type DraftValues = Omit<OfferInput, "lines"> & { lines: AccountingLineDraft[]; discount: string };
type DraftSession = {
  version: number;
  initial: DraftValues;
  values: DraftValues;
};

export interface OfferDetailProps {
  offer: Offer;
  sender?: OfferSender;
  customer: OfferRecipient;
  collaborators?: readonly Collaborator[];
  locale: string;
  backHref: string;
  customerHref: string;
  customers?: readonly OfferRecipient[];
  onGenerateDraftPdf?: (document: IssuedOffer) => Promise<Blob>;
  /** @deprecated Supply onSave for inline editing. */
  editHref?: string;
  pdfHref?: string;
  onGeneratePdf?: () => Promise<Blob>;
  pdfLoading?: boolean;
  pdfFallback?: ReactNode;
  onSave?: (version: number, values: OfferInput) => Promise<void>;
  onDelete?: (id: string, version: number) => Promise<void>;
  renderProductPicker?: (add: (line: AccountingLine) => void, defaultTaxBps: number) => ReactNode;
  onInvoice?: () => Promise<void>;
  invoiceActionLabel?: string;
  onIssue?: (version: number) => Promise<void>;
  onDecision?: (version: number, decision: "accepted" | "declined") => Promise<void>;
  onSend?: (issuedToken: string) => Promise<void>;
  labels?: Partial<OfferLabels & typeof offerEditorLabels>;
  linkComponent?: ComponentType<LinkProps>;
}

export function OfferDetail(props: OfferDetailProps) {
  return <OfferDetailContent key={props.offer.id} {...props} />;
}

function OfferDetailContent({
  offer,
  sender,
  customer,
  customers,
  onGenerateDraftPdf,
  locale,
  collaborators,
  backHref,
  onSave,
  onDelete,
  renderProductPicker,
  pdfHref,
  onGeneratePdf,
  pdfLoading,
  pdfFallback,
  onIssue,
  onInvoice,
  invoiceActionLabel,
  onDecision,
  onSend,
  labels,
  linkComponent: A = Link,
}: OfferDetailProps) {
  const l = { ...offerLabels, ...offerEditorLabels, ...labels };
  const [showIssued, setShowIssued] = useState(false);
  const reviewingDraft = !!offer.draft && (!offer.issued || !showIssued);
  const content = reviewingDraft ? offer.draft! : offer.issued!.content;
  const action = useCustomerAction(l.failed, offer.id);
  const sidebarId = `factory-offer-sidebar-${useId()}`;
  const issued = reviewingDraft ? null : offer.issued;
  const issue = reviewingDraft && onIssue;
  const decide = issued && offer.status === "pending" && onDecision;
  const sent = !!issued && !!offer.sentAt;
  const primarySend = !!issued && !sent && !!onSend && offer.status === "pending";
  const showDecision = !!decide && primarySend;
  const hasActions = onDelete || showDecision || (onInvoice && offer.status !== "accepted");

  const deletion = useRecordDeletion({
    items: [offer],
    scope: offer.id,
    getName: (item) => formatOfferNumber(item.number),
    onDelete: onDelete ? (id) => onDelete(id, offer.version) : undefined,
    label: l.deleteOffer,
    labels: { ...l, actionError: l.failed, pending: l.deleting },
    disabled: action.pending,
  });
  const canEdit = !!onSave && (reviewingDraft || !offer.draft);
  const { draft, values, pricing, parsed, setInvalid, titleId, pending, header, body, controls } =
    useDocumentEditor({
      content,
      currency: offer.currency,
      locale,
      version: offer.version,
      customer,
      customers,
      collaborators,
      renderProductPicker,
      onSave: canEdit ? onSave : undefined,
      labels: l,
      blocked: action.pending || deletion.pending,
      roundFinal: reviewingDraft || !!offer.issued?.roundFinal,
    });
  const recipient = offerAddressee(customer, values.address);
  const previewDraft = !!onGenerateDraftPdf && (!!draft || reviewingDraft);
  const invoiceButton = onInvoice && (
    <Button
      variant={offer.status === "accepted" ? "primary" : "secondary"}
      disabled={pending || !!draft}
      onClick={() => void action.run(onInvoice, invoiceActionLabel ?? l.createInvoice)}
    >
      {invoiceActionLabel ?? l.createInvoice}
    </Button>
  );
  const decisions = decide && (
    <>
      <Button
        variant={showDecision ? "secondary" : "outline"}
        disabled={pending || !!draft}
        onClick={() => void action.run(() => decide(offer.version, "declined"), l.updated)}
      >
        {l.decline}
      </Button>
      <Button
        variant={showDecision ? "secondary" : "primary"}
        disabled={pending || !!draft}
        onClick={() => void action.run(() => decide(offer.version, "accepted"), l.updated)}
      >
        {l.accept}
      </Button>
    </>
  );
  return (
    <article className={cn(contentSidebarDetailClass, "space-y-4")}>
      <div className="flex items-center">
        <PageBreadcrumb
          backLink={
            <BreadcrumbLink href={backHref} linkComponent={A} className="md:min-h-8">
              {l.back}
            </BreadcrumbLink>
          }
        >
          <p className="font-semibold">{formatOfferNumber(offer.number)}</p>
        </PageBreadcrumb>
        <div className="ms-auto flex items-center">
          <OfferBadge status={reviewingDraft ? "draft" : offer.status} labels={l} />
        </div>
      </div>{" "}
      <section aria-labelledby={titleId} className={tablePanelClass + " space-y-5"}>
        {offer.issued && offer.draft && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={reviewingDraft ? "primary" : "outline"}
              disabled={pending || !!draft}
              aria-pressed={reviewingDraft}
              onClick={() => setShowIssued(false)}
            >
              {l.draft}
            </Button>
            <Button
              variant={reviewingDraft ? "outline" : "primary"}
              disabled={pending || !!draft}
              aria-pressed={!reviewingDraft}
              onClick={() => setShowIssued(true)}
            >
              {l.issued}
            </Button>
          </div>
        )}
        <div className="hidden print:block">
          <DocumentAddresses sender={issued ?? sender} recipient={recipient} labels={l} />
        </div>
        {header(
          hasActions && (
            <DocumentMenu label={l.actions}>
              <AccountingActionSection
                headingId={sidebarId + "-actions"}
                title={l.actions}
                headerAction={
                  onDelete && (
                    <RecordDeleteButton
                      label={l.deleteOffer}
                      className={destructiveActionClass}
                      disabled={pending || !!draft}
                      onClick={(event) => deletion.open(offer.id, event.currentTarget)}
                    />
                  )
                }
              >
                {onInvoice && offer.status !== "accepted" && invoiceButton}
                {showDecision && decisions}
              </AccountingActionSection>
            </DocumentMenu>
          ),
        )}{" "}
        {body}{" "}
        <footer className="flex flex-wrap items-end justify-between gap-3 print:hidden">
          <div className="min-w-0 flex-1">
            {previewDraft ? (
              <AccountingPdfActions
                headingId={sidebarId + "-draft"}
                labels={l}
                filename={`offer-${offer.number}-draft.pdf`}
                pending={pending}
                sent={false}
                onGeneratePdf={async () => {
                  const input = offerInputSchema.safeParse({ ...values, pricing, lines: parsed });
                  if (!input.success) {
                    setInvalid(true);
                    throw new Error("INVALID_DRAFT");
                  }
                  return onGenerateDraftPdf({
                    issuer: "",
                    ...sender,
                    recipient,
                    content: input.data,
                    number: offer.number,
                    locale,
                    currency: offer.currency,
                    roundFinal: true,
                    issuedAt: new Date().toISOString(),
                    token: "draft",
                  });
                }}
              />
            ) : (
              issued && (
                <AccountingPdfActions
                  headingId={sidebarId + "-send"}
                  labels={l}
                  key={issued.token}
                  onGeneratePdf={onGeneratePdf}
                  pdfHref={pdfHref}
                  pdfLoading={pdfLoading}
                  pdfFallback={pdfFallback}
                  filename={`offer-${offer.number}.pdf`}
                  sent={sent}
                  pending={pending || !!draft}
                  primarySend={primarySend}
                  sendBlocked={!recipient.email ? l.emailHint : undefined}
                  afterSend={
                    <>
                      {!showDecision && decisions}
                      {offer.status === "accepted" && invoiceButton}
                      {offer.status === "declined" && onSave && (
                        <Button
                          variant="primary"
                          disabled={pending || !!draft}
                          onClick={() => {
                            if (offer.draft) setShowIssued(false);
                            else
                              void action.run(async () => {
                                await onSave(offer.version, issued.content);
                                setShowIssued(false);
                              }, l.saved);
                          }}
                        >
                          {l.revise}
                        </Button>
                      )}
                    </>
                  }
                  onSend={onSend ? () => action.run(() => onSend(issued.token), l.sent) : undefined}
                />
              )
            )}
            {!draft && action.feedback && (
              <div className="mt-3">
                <Feedback feedback={action.feedback} />
              </div>
            )}
          </div>
          {issue && (
            <Button
              variant="primary"
              disabled={pending || !!draft || !content.lines.length}
              onClick={() => void action.run(() => issue(offer.version), l.updated)}
            >
              <SendIcon aria-hidden="true" />
              {offer.issued ? l.reissue : l.issue}
            </Button>
          )}
        </footer>
        {controls}{" "}
      </section>
      {deletion.dialog}
    </article>
  );
}

export function useDocumentEditor({
  content,
  currency,
  locale,
  version,
  customer,
  customers,
  collaborators,
  renderProductPicker,
  onSave,
  labels: l,
  blocked,
  roundFinal,
  issuedTotals,
}: Pick<
  OfferDetailProps,
  "locale" | "customer" | "customers" | "collaborators" | "renderProductPicker" | "onSave"
> & {
  content: OfferInput;
  currency: string;
  version: number;
  labels: typeof offerLabels & typeof offerEditorLabels;
  blocked: boolean;
  roundFinal: boolean;
  issuedTotals?: ReturnType<typeof documentTotals>;
}) {
  const saveAction = useCustomerAction(l.failed, customer.id);
  const pending = blocked || saveAction.pending;
  const canEdit = !!onSave;
  const titleId = `factory-accounting-title-${useId()}`;
  const { digits } = moneyFormatter(currency, locale);
  const [draft, setDraft] = useState<DraftSession | null>(null);

  const [invalid, setInvalid] = useState(false);

  const base = {
    ...content,
    discount: String((content.pricing?.discountBps ?? 0) / 100),
    lines: content.lines.map((line, i) => editLine(line, digits, String(i))),
  };
  const values = draft?.values ?? base;
  const pricing = draft
    ? { ...values.pricing, discountBps: scaled(values.discount || "0", 2) }
    : values.pricing;
  const parsed = values.lines.map((line) => readLine(line, digits));
  const validAmounts = parsed.map(
    (line) => accountingLineSchema.safeParse({ ...line, description: "—" }).success,
  );
  const totals =
    !draft && issuedTotals
      ? issuedTotals
      : validAmounts.every(Boolean) && pricingPolicySchema.safeParse(pricing ?? {}).success
        ? documentTotals(parsed, currency, pricing ?? (!!draft || roundFinal))
        : undefined;
  const editable = canEdit && !pending;

  function update(apply: (previous: DraftValues) => DraftValues) {
    if (!editable) return;
    setInvalid(false);
    setDraft((previous) => {
      const initial = previous?.initial ?? base;
      const next = apply(previous?.values ?? initial);
      if (JSON.stringify(next) === JSON.stringify(initial)) return null;
      return { version: previous?.version ?? version, initial, values: next };
    });
  }

  function updateLines(apply: (lines: AccountingLineDraft[]) => AccountingLineDraft[]) {
    update((previous) => ({ ...previous, lines: apply(previous.lines) }));
  }

  function save() {
    if (!onSave || !draft || pending) return;
    const input = offerInputSchema.safeParse({ ...values, pricing, lines: parsed });
    if (!input.success) {
      setInvalid(true);
      return;
    }
    void saveAction.run(
      () => onSave(draft.version, input.data),
      l.saved,
      () => {
        setDraft(null);
      },
    );
  }

  function field(name: "title" | "date" | "validUntil" | "notes" | "terms") {
    const date = name === "date" || name === "validUntil";
    const multiline = name === "terms" || name === "notes";
    return (
      <InlineOfferField
        label={l[name]}
        value={values[name]}
        onChange={
          editable ? (value) => update((previous) => ({ ...previous, [name]: value })) : undefined
        }
        type={date ? "date" : multiline ? "textarea" : "text"}
        min={name === "validUntil" ? values.date : undefined}
        maxLength={multiline ? 5000 : date ? undefined : 200}
        indicator={date || name === "title"}
      />
    );
  }

  const defaultTax = values.pricing?.defaultTaxBps ?? (currency === "CHF" ? 810 : 0);
  const header = (menu: ReactNode) => (
    <header>
      <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
        <h1
          id={titleId}
          aria-label={values.title || l.title}
          className="min-w-0 text-xl font-semibold wrap-anywhere"
        >
          {field("title")}
        </h1>
        <div className="flex min-w-0 items-center gap-2">
          <RecipientDialog
            version={draft?.version ?? version}
            customer={customer}
            customers={customers}
            labels={l}
            address={values.address}
            disabled={pending}
            onChange={editable ? (address) => update((old) => ({ ...old, address })) : undefined}
          />
          {menu}{" "}
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-border py-3 text-sm">
        <dt>{l.date}</dt>
        <dd className="tabular-nums">{field("date")}</dd>
        <dt>{l.validUntil}</dt>
        <dd className="tabular-nums">{field("validUntil")}</dd>
      </dl>
    </header>
  );
  const body = (
    <>
      {" "}
      {(canEdit || values.notes) && (
        <section className={cn("text-sm", !values.notes && "print:hidden")}>
          {values.notes && <h2 className="font-semibold">{l.notes}</h2>}
          {field("notes")}
        </section>
      )}
      <AccountingLineTable
        rows={values.lines}
        version={draft?.version ?? version}
        locale={locale}
        labels={l}
        currency={currency}
        totals={totals}
        people={collaborators}
        update={canEdit ? updateLines : undefined}
        disabled={pending}
        productPicker={renderProductPicker}
        discount={values.discount}
        onDiscount={(discount) => update((old) => ({ ...old, discount }))}
        defaultTax={defaultTax}
        onTax={(next) =>
          update((old) => ({
            ...old,
            pricing: { ...old.pricing, defaultTaxBps: next },
            lines: changeDefaultTax(old.lines, defaultTax, next),
          }))
        }
        terms={
          (values.terms || canEdit) && (
            <section className={cn(!values.terms && "print:hidden")}>
              {values.terms && <h2 className="font-semibold">{l.terms}</h2>}
              {field("terms")}
            </section>
          )
        }
      />
    </>
  );
  const controls = (
    <>
      {" "}
      {draft && (
        <Feedback feedback={invalid ? { error: true, message: l.invalid } : saveAction.feedback} />
      )}
      {draft && (
        <div className="flex flex-wrap justify-end gap-2 print:hidden">
          <Button
            disabled={pending}
            onClick={() => {
              setDraft(null);
              setInvalid(false);
            }}
          >
            {l.cancel}
          </Button>
          <Button variant="primary" disabled={pending} onClick={save}>
            {l.save}
          </Button>
        </div>
      )}
    </>
  );
  return {
    draft,
    values,
    pricing,
    parsed,
    setInvalid,
    titleId,
    pending,
    header,
    body,
    controls,
    totals,
  };
}
