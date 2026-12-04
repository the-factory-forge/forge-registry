"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import { ArrowUpIcon, ArrowDownIcon, Trash2Icon, PlusIcon, XIcon } from "lucide-react";
import { useRef, useState, type ComponentType, type ReactNode } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { Link, type LinkProps } from "@/components/link";
import { NativeSelect } from "@/components/native-select";
import {
  editLine,
  readLine,
  scaled,
  useAccountingLineOrder,
  type AccountingLineControls,
} from "@/components/plugins/accounting/line-draft";
import {
  offerEditorLabels,
  offerLabels,
  type OfferLabels,
} from "@/components/plugins/accounting/offers/labels";
import {
  emptyLine,
  emptyOffer,
  formatOfferNumber,
  lineAmounts,
  moneyFormatter,
  offerInputSchema,
  accountingLineSchema,
  pricingPolicySchema,
  documentTotals,
  recipientAddressLines,
  type OfferInput,
  type AccountingLine,
  type Offer,
  type OfferRecipient,
  type OfferSender,
} from "@/components/plugins/accounting/offers/model";
import { inputClass, Feedback, useCustomerAction } from "@/components/plugins/customers/ui";
import { customerDisplayName } from "@/components/plugins/customers/utils";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { cn } from "@/components/utils/cn";
import { destructiveActionClass } from "@/components/utils/destructive-action";
import { outlineButtonClass } from "@/components/utils/table-controls";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableCellClass,
  tableClass,
  tableHeaderClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";

const lineInputClass = cn(inputClass, "rounded-md px-2 md:h-8");
export function Recipient({ customer }: { customer: OfferRecipient }) {
  return (
    <address className="text-sm leading-relaxed not-italic">
      {recipientAddressLines(customer).map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </address>
  );
}
export function DocumentAddresses({
  sender,
  recipient,
  customerHref,
  labels,
  customerPicker,
  linkComponent: A = Link,
}: {
  sender?: OfferSender;
  recipient?: OfferRecipient;
  customerHref?: string;
  labels: OfferLabels;
  customerPicker?: ReactNode;
  linkComponent?: ComponentType<LinkProps>;
}) {
  return (
    <div className="@container/addresses space-y-4">
      {sender && (
        <div className="@min-[32rem]/addresses:w-1/2">
          <h2 className="mb-1 text-sm text-muted-foreground">{labels.sender}</h2>
          <address className="text-sm leading-relaxed wrap-anywhere not-italic">
            <strong>{sender.issuer}</strong>
            {sender.issuerAddress && (
              <div className="whitespace-pre-line">{sender.issuerAddress}</div>
            )}
          </address>
        </div>
      )}
      <div
        className={
          sender ? "@min-[32rem]/addresses:ml-auto @min-[32rem]/addresses:w-1/2" : undefined
        }
      >
        {customerPicker ?? <h2 className="text-sm text-muted-foreground">{labels.recipient}</h2>}
        {recipient && (
          <div className="mt-1 wrap-anywhere">
            <Recipient customer={recipient} />
            {customerHref && (
              <A className="text-sm underline" href={customerHref}>
                {labels.editCustomer}
              </A>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
export function OfferTotals({
  lines,
  currency,
  locale,
  labels: l,
}: {
  lines: AccountingLine[];
  currency: string;
  locale: string;
  labels: OfferLabels;
}) {
  const amounts = documentTotals(lines, currency);
  const money = moneyFormatter(currency, locale).format;
  return (
    <dl
      aria-label={l.totals}
      className="ml-auto grid w-fit grid-cols-[1fr_auto] gap-x-8 gap-y-1 text-sm tabular-nums"
    >
      <dt>{l.net}</dt>
      <dd className="text-right">{money(amounts.net)}</dd>
      {amounts.taxes.map((t) => (
        <div key={t.rate} className="contents">
          <dt>
            {l.taxAmount} {t.rate / 100}%
          </dt>
          <dd className="text-right">{money(t.amount)}</dd>
        </div>
      ))}
      {amounts.adjustment !== 0 && (
        <>
          <dt>{l.adjustment}</dt>
          <dd className="text-right">
            {amounts.adjustment > 0 ? "+" : ""}
            {money(amounts.adjustment)}
          </dd>
        </>
      )}
      <dt className="font-bold">{l.gross}</dt>
      <dd className="text-right font-bold">{money(amounts.gross)}</dd>
    </dl>
  );
}
export const numericColumnClass = "text-end whitespace-nowrap tabular-nums";

export function AccountingLinePosition({
  position,
  labels,
  controls,
}: {
  position: number;
  labels: Pick<OfferLabels, "up" | "down"> & Pick<typeof offerEditorLabels, "reorderLine">;
  controls?: AccountingLineControls;
}) {
  return (
    <th
      scope="row"
      aria-label={String(position)}
      className={cn(tableCellClass, "py-0 text-start font-normal tabular-nums")}
    >
      {controls ? (
        <div className="flex items-center print:contents">
          <Button
            variant="secondary"
            type="button"
            aria-label={labels.reorderLine + " " + position}
            aria-keyshortcuts="ArrowUp ArrowDown"
            className="-ms-1.5 touch-none px-1.5 font-normal select-none enabled:cursor-grab enabled:active:cursor-grabbing disabled:opacity-100 print:contents"
            disabled={!controls.moveUp && !controls.moveDown}
            {...controls.handle}
          >
            <span>{position}</span>
          </Button>
          <div className="flex group-hover/offer-line:pointer-events-auto group-hover/offer-line:opacity-100 has-[:focus-visible]:opacity-100 print:hidden [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0">
            {[
              { label: labels.up, Icon: ArrowUpIcon, move: controls.moveUp },
              { label: labels.down, Icon: ArrowDownIcon, move: controls.moveDown },
            ].map(({ label, Icon, move }) => (
              <IconButton
                variant="secondary"
                key={label}
                label={label}
                className="size-10 shrink-0 p-0 md:size-7 md:min-h-7"
                disabled={!move}
                onClick={move}
              >
                <Icon aria-hidden="true" />
              </IconButton>
            ))}
          </div>
        </div>
      ) : (
        position
      )}
    </th>
  );
}

type AccountingLineLabels = OfferLabels & Partial<Pick<typeof offerEditorLabels, "cancel">>;

function AccountingLineAdd({
  labels,
  disabled,
  onAddLine,
  productPicker,
  focusNewLine,
}: {
  labels: AccountingLineLabels;
  disabled?: boolean;
  onAddLine: (line?: AccountingLine) => void;
  productPicker?: OfferEditorProps["renderProductPicker"];
  focusNewLine: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [showProducts, setShowProducts] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const skipReturnFocus = useRef(false);
  const plus = <PlusIcon aria-hidden="true" />;
  if (!productPicker) {
    return (
      <IconButton label={labels.add} disabled={disabled} onClick={() => onAddLine()}>
        {plus}
      </IconButton>
    );
  }

  return (
    <>
      <Popover.Root
        open={open && !disabled}
        onOpenChange={(next) => {
          if (next) skipReturnFocus.current = false;
          setOpen(next);
        }}
      >
        <Popover.Trigger
          ref={trigger}
          render={
            <IconButton
              label={labels.add}
              className="aria-expanded:bg-primary aria-expanded:text-primary-foreground"
            />
          }
          disabled={disabled}
        >
          {plus}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner align="end" sideOffset={4} className="z-50">
            <Popover.Popup
              aria-label={labels.add}
              className="grid max-w-[min(20rem,calc(100vw-2rem))] min-w-32 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg print:hidden"
              finalFocus={() => !skipReturnFocus.current}
            >
              <Button
                variant="secondary"
                className="justify-start hover:bg-accent hover:text-accent-foreground"
                onClick={() => {
                  skipReturnFocus.current = focusNewLine;
                  setOpen(false);
                  onAddLine();
                }}
              >
                {labels.entry ?? offerLabels.entry}
              </Button>
              <Button
                variant="secondary"
                className="justify-start hover:bg-accent hover:text-accent-foreground"
                onClick={() => {
                  skipReturnFocus.current = true;
                  setOpen(false);
                  setShowProducts(true);
                }}
              >
                {labels.product ?? offerLabels.product}
              </Button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Dialog.Root open={showProducts} onOpenChange={setShowProducts}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30 print:hidden" />
          <Dialog.Popup
            finalFocus={trigger}
            className="fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl print:hidden"
          >
            <Dialog.Title className="flex min-h-10 items-center pe-12 text-lg font-semibold md:min-h-8">
              {labels.selectProduct}
            </Dialog.Title>
            <fieldset disabled={disabled} className="min-w-0">
              {productPicker((line) => {
                if (disabled) return;
                setShowProducts(false);
                onAddLine(line);
              })}
            </fieldset>
            <Dialog.Close
              render={
                <IconButton
                  variant="secondary"
                  label={labels.cancel ?? offerEditorLabels.cancel}
                  className="absolute end-5 top-5"
                />
              }
            >
              <XIcon aria-hidden="true" />
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

export function AccountingLineTable<T extends { key: string }>(
  props: {
    labels: AccountingLineLabels;
    totals?: ReturnType<typeof documentTotals>;
    money: (amount: number) => string;
    currency: string;
    lineActions?: boolean;
    inlineEditing?: boolean;
    onAddLine?: (line?: AccountingLine) => void;
    productPicker?: OfferEditorProps["renderProductPicker"];
    addLineDisabled?: boolean;
  } & (
    | { rows: readonly T[]; children: (line: T, index: number) => ReactNode }
    | { rows?: undefined; children: ReactNode }
  ),
) {
  const {
    labels: l,
    totals,
    money,
    currency,
    lineActions = false,
    inlineEditing = false,
    onAddLine,
    productPicker,
    addLineDisabled,
  } = props;
  return (
    <div className="overflow-x-auto">
      <DataTable
        className={cn(
          tableClass,
          inlineEditing &&
            "not-print:min-w-[42rem] not-print:table-fixed not-print:wrap-anywhere not-print:[&_td]:whitespace-normal",
        )}
        aria-label={l.lines}
        data={props.rows ?? []}
        getRowId={(line) => line.key}
        columns={[
          tableColumn(
            "position",
            <th
              scope="col"
              className={cn(tableHeaderClass, inlineEditing && "not-print:w-32 md:not-print:w-28")}
            >
              <span className="sr-only">{l.position ?? offerLabels.position}</span>
            </th>,
          ),
          tableColumn(
            "description",
            <th scope="col" className={tableHeaderClass}>
              {l.description}
            </th>,
          ),
          ...(
            [
              ["quantity", "not-print:w-[13%]"],
              ["price", "not-print:w-[14%]"],
              ["discount", "not-print:w-[12%]"],
              ["tax", "not-print:w-[9%]"],
              ["net", "not-print:w-[14%]"],
            ] as const
          ).map(([field, width]) =>
            tableColumn(
              field,
              <th
                scope="col"
                className={cn(
                  tableHeaderClass,
                  numericColumnClass,
                  inlineEditing && "not-print:whitespace-normal",
                  inlineEditing && width,
                )}
              >
                {l[field]}
                {(field === "price" || field === "net") && ` (${currency})`}
              </th>,
            ),
          ),
          tableColumn(
            "actions",
            lineActions && (
              <th
                scope="col"
                className={cn(
                  tableActionHeaderClass,
                  onAddLine && "py-0 print:hidden",
                  inlineEditing && "not-print:w-12",
                )}
              >
                <span className="sr-only">{l.actions}</span>
                {onAddLine && (
                  <AccountingLineAdd
                    labels={l}
                    disabled={addLineDisabled}
                    onAddLine={onAddLine}
                    productPicker={productPicker}
                    focusNewLine={inlineEditing}
                  />
                )}
              </th>
            ),
          ),
        ]}
        headerRowClassName={tableRowClass}
        afterRows={props.rows ? undefined : props.children}
        footer={
          totals && (
            <tfoot>
              {[
                ...(totals.discount
                  ? [[l.globalDiscount ?? "Document discount", -totals.discount] as const]
                  : []),
                [l.net, totals.net] as const,
                ...totals.taxes.map(
                  ({ rate, amount }) => [l.taxAmount + " " + rate / 100 + "%", amount] as const,
                ),
                ...(totals.adjustment ? [[l.adjustment, totals.adjustment] as const] : []),
                [l.gross, totals.gross] as const,
              ].map(([label, amount]) => (
                <tr
                  key={label}
                  className={cn(
                    "last:[&>*]:border-y last:[&>*]:border-border",
                    (label === l.net || label === l.gross) && "font-bold",
                  )}
                >
                  <td aria-hidden="true" />
                  <th
                    scope="row"
                    colSpan={5}
                    className={cn(tableCellClass, "py-1 text-start [font-weight:inherit]")}
                  >
                    {label}
                  </th>
                  <td
                    className={cn(
                      tableCellClass,
                      numericColumnClass,
                      "sticky end-0 bg-card py-1 backdrop-blur-sm supports-backdrop-filter:bg-card/80",
                    )}
                  >
                    {label === l.adjustment && amount > 0 ? "+" : ""}
                    {money(amount)}
                  </td>
                  {lineActions && <td aria-hidden="true" />}
                </tr>
              ))}
            </tfoot>
          )
        }
      >
        {(line, index) => props.rows && props.children(line, index)}
      </DataTable>
    </div>
  );
}

export interface OfferEditorProps {
  offer?: Offer;
  sender?: OfferSender;
  customerId?: string;
  customers: readonly OfferRecipient[];
  today: string;
  currency: string;
  locale: string;
  backHref: string;
  getCustomerHref: (id: string) => string;
  onSave: (customerId: string, values: OfferInput, version?: number) => Promise<void>;
  onDelete?: (id: string, version: number) => Promise<void>;
  renderProductPicker?: (add: (line: AccountingLine) => void) => ReactNode;
  labels?: Partial<OfferLabels & typeof offerEditorLabels>;
  linkComponent?: ComponentType<LinkProps>;
}
export function DocumentEditor({
  defaultValues,
  formatNumber,
  record,
  sender,
  customerId,
  customers,
  currency,
  locale,

  backHref,
  getCustomerHref,
  onSave,
  onDelete,
  renderProductPicker,
  labels,
  linkComponent: A = Link,
}: Omit<OfferEditorProps, "record" | "today"> & {
  record?: Pick<Offer, "id" | "number" | "version" | "customerId" | "currency">;
  defaultValues: OfferInput;
  formatNumber: (value: number) => string;
}) {
  const l = { ...offerLabels, ...offerEditorLabels, ...labels };
  const {
    digits,
    format: money,
    formatAmount,
  } = moneyFormatter(record?.currency ?? currency, locale);
  const [base] = useState(() => ({
    version: record?.version,
    values: defaultValues,
  }));
  const [values, setValues] = useState(base.values);
  const [discount, setDiscount] = useState(String((base.values.pricing?.discountBps ?? 0) / 100));
  const pricing = { ...values.pricing, discountBps: scaled(discount || "0", 2) };
  const [lines, setLines] = useState(() =>
    base.values.lines.map((line) => editLine(line, digits, crypto.randomUUID())),
  );
  const [owner, setOwner] = useState(record?.customerId ?? customerId ?? "");
  const customer = customers.find((c) => c.id === owner);
  const [invalid, setInvalid] = useState(false);
  const action = useCustomerAction(l.failed, record?.id ?? customerId);
  const formRef = useRef<HTMLFormElement>(null);
  const version = base.version;
  const deletion = useRecordDeletion({
    items: record ? [record] : [],
    scope: record?.id,
    getName: (item) => formatNumber(item.number),
    onDelete: onDelete && version !== undefined ? (id) => onDelete(id, version) : undefined,
    label: l.deleteOffer,
    labels: { ...l, actionError: l.failed, pending: l.deleting },
    disabled: action.pending,
    returnFocus: formRef,
  });
  const pending = action.pending || deletion.pending;
  const snapshot = JSON.stringify([
    values,
    discount,
    owner,
    lines.map(({ key: _key, ...line }) => line),
  ]);
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const pristine = !!record && snapshot === savedSnapshot;
  const parsed = lines.map((line) => readLine(line, digits));
  const validAmounts = parsed.map(
    (line) => accountingLineSchema.safeParse({ ...line, description: "—" }).success,
  );
  const fields = [
    { field: "priceMinor", label: l.price, step: 10 ** -digits, min: 0 },
    { field: "discountBps", label: l.discount, step: 0.01, min: 0, max: 100 },
    { field: "taxBps", label: l.tax, step: 0.01, min: 0, max: 100 },
  ] as const;
  function add(line = emptyLine()) {
    const next = editLine(line, digits, crypto.randomUUID());
    setLines((old) => [...old, next]);
  }
  function change(key: string, field: string, value: string) {
    setLines((old) => old.map((line) => (line.key === key ? { ...line, [field]: value } : line)));
  }
  const order = useAccountingLineOrder(lines, setLines, pending);
  return (
    <div className="space-y-4">
      <PageBreadcrumb
        backLink={
          <BreadcrumbLink href={backHref} linkComponent={A}>
            {l.back}
          </BreadcrumbLink>
        }
      >
        <h1 className="text-2xl font-semibold">
          {record ? l.editing + " " + formatNumber(record.number) : l.newOffer}
        </h1>
      </PageBreadcrumb>
      <form
        ref={formRef}
        tabIndex={-1}
        className={tablePanelClass + " space-y-5"}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending || pristine) return;
          const input = offerInputSchema.safeParse({ ...values, pricing, lines: parsed });
          setInvalid(!input.success || !customer);
          if (input.success && customer)
            void action.run(
              () => onSave(customer.id, input.data, base.version),
              l.saved,
              () => setSavedSnapshot(snapshot),
            );
        }}
      >
        <fieldset disabled={pending} className="min-w-0 space-y-5">
          <DocumentAddresses
            sender={sender}
            recipient={customer}
            customerHref={customer && getCustomerHref(customer.id)}
            labels={l}
            linkComponent={A}
            customerPicker={
              <label className="block text-sm font-medium">
                {l.customer}
                <NativeSelect
                  className={inputClass}
                  value={owner}
                  required
                  disabled={!!(record || customerId)}
                  onChange={(e) => setOwner(e.target.value)}
                >
                  <option value="">{l.choose}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {customerDisplayName(c)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            }
          />
          <section className="grid gap-3 sm:grid-cols-2">
            {(["title", "date", "validUntil"] as const).map((f) => (
              <label
                key={f}
                className={
                  f === "title"
                    ? "block text-sm font-medium sm:col-span-2"
                    : "block text-sm font-medium"
                }
              >
                {l[f]}
                <input
                  required
                  className={inputClass}
                  type={f === "title" ? "text" : "date"}
                  maxLength={200}
                  min={f === "validUntil" ? values.date : undefined}
                  value={values[f]}
                  onChange={(e) => setValues({ ...values, [f]: e.target.value })}
                />
              </label>
            ))}
          </section>
          <section className="space-y-3">
            <AccountingLineTable
              rows={lines}
              labels={l}
              money={money}
              currency={record?.currency ?? currency}
              lineActions
              onAddLine={add}
              productPicker={renderProductPicker}
              addLineDisabled={pending}
              totals={
                validAmounts.every(Boolean) && pricingPolicySchema.safeParse(pricing).success
                  ? documentTotals(parsed, record?.currency ?? currency, pricing)
                  : undefined
              }
            >
              {(line, i) => (
                <tr
                  key={line.key}
                  className={cn(tableRowClass, "group/offer-line", order.rowClass(line.key))}
                >
                  <AccountingLinePosition
                    position={i + 1}
                    labels={l}
                    controls={order.controls(line.key, i)}
                  />
                  <td className={cn(tableCellClass, "w-full")}>
                    <textarea
                      aria-label={l.description + " " + (i + 1)}
                      required
                      maxLength={2000}
                      rows={1}
                      className={cn(
                        lineInputClass,
                        "field-sizing-content min-h-10 min-w-40 py-1.5 md:h-auto md:min-h-8",
                      )}
                      value={line.description}
                      onChange={(e) => change(line.key, "description", e.target.value)}
                    />
                  </td>
                  <td className={tableCellClass}>
                    <div className="flex justify-end gap-1">
                      <input
                        aria-label={l.quantity + " " + (i + 1)}
                        className={cn(lineInputClass, "w-24 min-w-24 text-end tabular-nums")}
                        type="number"
                        required
                        min={line.billableMinutes === undefined ? 0.001 : 0}
                        step={line.billableMinutes === undefined ? 0.001 : 1}
                        value={line.billableMinutes ?? line.quantityMilli}
                        onChange={(e) =>
                          change(
                            line.key,
                            line.billableMinutes === undefined
                              ? "quantityMilli"
                              : "billableMinutes",
                            e.target.value,
                          )
                        }
                      />
                      <input
                        aria-label={l.unit + " " + (i + 1)}
                        className={cn(lineInputClass, "w-24 min-w-24")}
                        type="text"
                        maxLength={40}
                        value={line.billableMinutes === undefined ? line.unit : "min"}
                        disabled={line.billableMinutes !== undefined}
                        onChange={(e) => change(line.key, "unit", e.target.value)}
                      />
                    </div>
                  </td>
                  {fields.map(({ field, label, ...limits }) => (
                    <td key={field} className={tableCellClass}>
                      <input
                        {...limits}
                        aria-label={label + " " + (i + 1)}
                        className={cn(lineInputClass, "w-24 min-w-24 text-end tabular-nums")}
                        required
                        type="number"
                        value={line[field]}
                        onChange={(e) => change(line.key, field, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className={cn(tableCellClass, numericColumnClass)}>
                    {validAmounts[i] ? formatAmount(lineAmounts(parsed[i]).net) : "—"}
                  </td>
                  <td className={tableActionCellClass}>
                    <IconButton
                      variant="destructive"
                      label={l.remove}
                      onClick={() => setLines((old) => old.filter((r) => r.key !== line.key))}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </IconButton>
                  </td>
                </tr>
              )}
            </AccountingLineTable>
          </section>
          <label className="block text-sm font-medium">
            {l.globalDiscount ?? "Document discount (%)"}
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              className={cn(inputClass, "max-w-40")}
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </label>
          {(["terms", "notes"] as const).map((f) => (
            <label key={f} className="block text-sm font-medium">
              {l[f]}
              <textarea
                className={inputClass + " h-auto py-2"}
                maxLength={5000}
                value={values[f]}
                onChange={(e) => setValues({ ...values, [f]: e.target.value })}
              />
            </label>
          ))}
        </fieldset>
        <Feedback feedback={invalid ? { error: true, message: l.invalid } : action.feedback} />
        <div className="flex flex-wrap items-center gap-2">
          {record && onDelete && (
            <RecordDeleteButton
              label={l.deleteOffer}
              className={destructiveActionClass}
              disabled={pending}
              onClick={(event) => deletion.open(record.id, event.currentTarget)}
            />
          )}
          <div className="ms-auto flex flex-wrap justify-end gap-2">
            {record &&
              (pending ? (
                <Button disabled>{l.cancel}</Button>
              ) : (
                <A href={backHref} className={outlineButtonClass}>
                  {l.cancel}
                </A>
              ))}
            <Button variant="primary" type="submit" disabled={pending || pristine}>
              {l.save}
            </Button>
          </div>
        </div>
        {deletion.dialog}
      </form>
    </div>
  );
}

export function OfferEditor({ offer, today, ...props }: OfferEditorProps) {
  return (
    <DocumentEditor
      {...props}
      record={offer}
      formatNumber={formatOfferNumber}
      defaultValues={offer?.draft ?? offer?.issued?.content ?? emptyOffer(today)}
    />
  );
}
