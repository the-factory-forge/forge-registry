"use client";
import { Trash2Icon, SendIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { useId, useState, type ComponentType, type ReactNode } from "react";

import { BackLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import {
  ContentSidebarLayout,
  ContentSidebarHeader,
  contentSidebarDetailClass,
  contentSidebarBelowHeaderClass,
  contentSidebarCardClass,
} from "@/components/layouts/content-sidebar-layout";
import { Link, type LinkProps } from "@/components/link";
import {
  DocumentAddresses,
  AccountingLinePosition,
  AccountingLineTable,
  numericColumnClass,
} from "@/components/plugins/accounting/editor";
import { InlineOfferField } from "@/components/plugins/accounting/inline-field";
import {
  editLine,
  readLine,
  scaled,
  useAccountingLineOrder,
  type AccountingLineDraft,
} from "@/components/plugins/accounting/line-draft";
import {
  offerEditorLabels,
  offerLabels,
  type OfferLabels,
} from "@/components/plugins/accounting/offers/labels";
import { OfferBadge } from "@/components/plugins/accounting/offers/list";
import {
  emptyLine,
  lineAmounts,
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
import {
  AccountingActionSection,
  AccountingPdfActions,
} from "@/components/plugins/accounting/sidebar-actions";
import { Feedback, useCustomerAction } from "@/components/plugins/customers/ui";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { cn } from "@/components/utils/cn";
import { destructiveActionClass } from "@/components/utils/destructive-action";
import {
  tableActionCellClass,
  tablePanelClass,
  tableCellClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { viewPreferenceKey } from "@/components/utils/view-preference";

const rowControlClass =
  "group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:hover)]:opacity-0 print:hidden";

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
  locale: string;
  backHref: string;
  customerHref: string;
  /** @deprecated Supply onSave for inline editing. */
  editHref?: string;
  pdfHref?: string;
  onGeneratePdf?: () => Promise<Blob>;
  pdfLoading?: boolean;
  pdfFallback?: ReactNode;
  onSave?: (version: number, values: OfferInput) => Promise<void>;
  onDelete?: (id: string, version: number) => Promise<void>;
  renderProductPicker?: (add: (line: AccountingLine) => void) => ReactNode;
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
  locale,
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
  const { digits, format: money, formatAmount } = moneyFormatter(offer.currency, locale);
  const [draft, setDraft] = useState<DraftSession | null>(null);
  const [newLine, setNewLine] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const canEdit = !!onSave && (reviewingDraft || !offer.draft);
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
    validAmounts.every(Boolean) && pricingPolicySchema.safeParse(pricing ?? {}).success
      ? documentTotals(
          parsed,
          offer.currency,
          pricing ?? (!!draft || reviewingDraft || !!offer.issued?.roundFinal),
        )
      : undefined;
  const action = useCustomerAction(l.failed, offer.id);
  const saveAction = useCustomerAction(l.failed, offer.id);
  const titleId = `factory-offer-title-${useId()}`;
  const sidebarId = `factory-offer-sidebar-${useId()}`;
  const issued = reviewingDraft ? null : offer.issued;
  const issue = reviewingDraft && onIssue;
  const decide = issued && offer.status === "pending" && onDecision;
  const hasActions = onDelete || issue || decide || onInvoice;
  const sent = !!issued && !!offer.sentAt;
  const hasSend =
    issued && (onGeneratePdf || pdfHref || pdfLoading || pdfFallback || onSend || sent);
  const hasSidebar = hasActions || hasSend;
  const deletion = useRecordDeletion({
    items: [offer],
    scope: offer.id,
    getName: (item) => formatOfferNumber(item.number),
    onDelete: onDelete ? (id) => onDelete(id, offer.version) : undefined,
    label: l.deleteOffer,
    labels: { ...l, actionError: l.failed, pending: l.deleting },
    disabled: action.pending || saveAction.pending || !!draft,
  });
  const pending = action.pending || saveAction.pending || deletion.pending;
  const editable = canEdit && !pending;

  function update(apply: (previous: DraftValues) => DraftValues) {
    if (!editable) return;
    setInvalid(false);
    setDraft((previous) => {
      const initial = previous?.initial ?? base;
      const next = apply(previous?.values ?? initial);
      if (JSON.stringify(next) === JSON.stringify(initial)) return null;
      return { version: previous?.version ?? offer.version, initial, values: next };
    });
  }

  function updateLines(apply: (lines: AccountingLineDraft[]) => AccountingLineDraft[]) {
    update((previous) => ({ ...previous, lines: apply(previous.lines) }));
  }

  function add(line: AccountingLine, focus = false) {
    if (values.lines.length >= 200) return;
    const next = editLine(line, digits, crypto.randomUUID());
    if (focus) setNewLine(next.key);
    updateLines((lines) => (lines.length < 200 ? [...lines, next] : lines));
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
        setShowIssued(false);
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

  const order = useAccountingLineOrder(values.lines, updateLines, !editable);

  function lineField(
    line: AccountingLineDraft,
    i: number,
    name: Exclude<keyof AccountingLineDraft, "key">,
    label: string,
    display?: string,
  ) {
    const description = name === "description";
    const unit = name === "unit";
    return (
      <InlineOfferField
        label={label + " " + (i + 1)}
        value={line[name] ?? ""}
        display={display}
        onChange={
          editable
            ? (value) =>
                updateLines((lines) =>
                  lines.map((item) => (item.key === line.key ? { ...item, [name]: value } : item)),
                )
            : undefined
        }
        type={description ? "textarea" : unit ? "text" : "decimal"}
        maxLength={description ? 2000 : unit ? 40 : undefined}
        contentEditable
        startEditing={description && newLine === line.key}
      />
    );
  }

  return (
    <article className={cn(contentSidebarDetailClass, "space-y-4")}>
      <ContentSidebarLayout
        className={contentSidebarBelowHeaderClass}
        defaultOpen
        preferenceKey={viewPreferenceKey("offers", "detail", "actions")}
        renderHeader={(open, setOpen) => (
          <ContentSidebarHeader
            toggle={
              hasSidebar
                ? {
                    label: l.actions,
                    open,
                    onOpenChange: setOpen,
                    "aria-controls": open ? sidebarId : undefined,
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
              <p className="font-semibold">{formatOfferNumber(offer.number)}</p>
            </PageBreadcrumb>
            <div className="ms-auto flex items-center">
              <OfferBadge status={reviewingDraft ? "draft" : offer.status} labels={l} />
            </div>
          </ContentSidebarHeader>
        )}
        sidebar={
          hasSidebar ? (
            <aside
              id={sidebarId}
              aria-labelledby={sidebarId + (hasActions ? "-actions" : "-send")}
              className={contentSidebarCardClass}
            >
              {hasActions && (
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
                  {(issue || decide || onInvoice) && (
                    <>
                      {onInvoice && (
                        <Button
                          variant="secondary"
                          disabled={pending || !!draft}
                          onClick={() =>
                            void action.run(onInvoice, invoiceActionLabel ?? l.createInvoice)
                          }
                        >
                          {invoiceActionLabel ?? l.createInvoice}
                        </Button>
                      )}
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
                      {decide &&
                        (
                          [
                            ["accepted", l.accept, ThumbsUpIcon],
                            ["declined", l.decline, ThumbsDownIcon],
                          ] as const
                        ).map(([decision, label, Icon]) => (
                          <Button
                            variant="secondary"
                            key={decision}
                            disabled={pending || !!draft}
                            onClick={() =>
                              void action.run(() => decide(offer.version, decision), l.updated)
                            }
                          >
                            <Icon aria-hidden="true" />
                            {label}
                          </Button>
                        ))}
                    </>
                  )}
                </AccountingActionSection>
              )}
              {hasSend && (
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
                  onSend={onSend ? () => action.run(() => onSend(issued.token), l.sent) : undefined}
                />
              )}
              {!draft && action.feedback && (
                <div className="mt-3">
                  <Feedback feedback={action.feedback} />
                </div>
              )}
            </aside>
          ) : undefined
        }
      >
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
            <DocumentAddresses sender={issued ?? sender} recipient={customer} labels={l} />
          </div>
          <header>
            <h1
              id={titleId}
              aria-label={values.title || l.title}
              className="border-b border-border pb-2 text-xl font-semibold wrap-anywhere"
            >
              {field("title")}
            </h1>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-border py-3 text-sm">
              <dt>{l.date}</dt>
              <dd className="tabular-nums">{field("date")}</dd>
              <dt>{l.validUntil}</dt>
              <dd className="tabular-nums">{field("validUntil")}</dd>
            </dl>
          </header>
          {content.notes && (
            <section className="text-sm">
              <h2 className="font-semibold">{l.notes}</h2>
              <div className={!values.notes ? "text-muted-foreground" : undefined}>
                {field("notes")}
              </div>
            </section>
          )}
          <AccountingLineTable
            rows={values.lines}
            labels={l}
            money={money}
            currency={offer.currency}
            totals={totals}
            lineActions={canEdit}
            inlineEditing={canEdit}
            onAddLine={canEdit ? (line) => add(line ?? emptyLine(), !line) : undefined}
            productPicker={renderProductPicker}
            addLineDisabled={!editable || values.lines.length >= 200}
          >
            {(line, i) => (
              <tr
                className={cn(tableRowClass, "group/offer-line", order.rowClass(line.key))}
                key={line.key}
              >
                <AccountingLinePosition
                  position={i + 1}
                  labels={l}
                  controls={canEdit ? order.controls(line.key, i) : undefined}
                />
                <td className={cn(tableCellClass, "wrap-anywhere")}>
                  {lineField(line, i, "description", l.description)}
                </td>
                <td className={cn(tableCellClass, "text-end tabular-nums")}>
                  <div className="flex flex-wrap items-center justify-end gap-x-1">
                    {lineField(
                      line,
                      i,
                      line.billableMinutes === undefined ? "quantityMilli" : "billableMinutes",
                      l.quantity,
                    )}
                    {line.billableMinutes !== undefined
                      ? "min"
                      : (canEdit || line.unit) &&
                        lineField(line, i, "unit", l.unit, line.unit || (canEdit ? "—" : ""))}
                  </div>
                </td>
                {(
                  [
                    [
                      "priceMinor",
                      l.price,
                      validAmounts[i] ? formatAmount(parsed[i].priceMinor) : line.priceMinor,
                    ],
                    ["discountBps", l.discount, line.discountBps && line.discountBps + "%"],
                    ["taxBps", l.tax, line.taxBps && line.taxBps + "%"],
                  ] as const
                ).map(([name, label, display]) => (
                  <td key={name} className={cn(tableCellClass, numericColumnClass)}>
                    {lineField(line, i, name, label, display)}
                  </td>
                ))}
                <td className={cn(tableCellClass, numericColumnClass)}>
                  {validAmounts[i] ? formatAmount(lineAmounts(parsed[i]).net) : "—"}
                </td>
                {canEdit && (
                  <td className={cn(tableActionCellClass, "py-0 print:hidden")}>
                    <IconButton
                      variant="destructive"
                      label={l.remove}
                      className={cn("border-0 md:size-7", rowControlClass)}
                      disabled={!editable}
                      onClick={() =>
                        updateLines((lines) => lines.filter((item) => item.key !== line.key))
                      }
                    >
                      <Trash2Icon aria-hidden="true" />
                    </IconButton>
                  </td>
                )}
              </tr>
            )}
          </AccountingLineTable>
          {canEdit || values.pricing?.discountBps ? (
            <div className="text-sm">
              {l.globalDiscount}:{" "}
              <InlineOfferField
                label={l.globalDiscount}
                value={values.discount}
                type="decimal"
                onChange={
                  editable
                    ? (value) =>
                        update((previous) => ({
                          ...previous,
                          discount: value,
                        }))
                    : undefined
                }
              />
            </div>
          ) : null}
          {(values.terms || canEdit) && (
            <section className={cn("text-sm", !values.terms && "print:hidden")}>
              {values.terms && <h2 className="font-semibold">{l.terms}</h2>}
              <div>{field("terms")}</div>
            </section>
          )}
          {!content.notes && (canEdit || values.notes) && (
            <div className={cn("text-sm", !values.notes && "text-muted-foreground print:hidden")}>
              {field("notes")}
            </div>
          )}
          {draft && (
            <Feedback
              feedback={invalid ? { error: true, message: l.invalid } : saveAction.feedback}
            />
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
        </section>
      </ContentSidebarLayout>
      {deletion.dialog}
    </article>
  );
}
