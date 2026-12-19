"use client";
import { Dialog } from "@base-ui/react/dialog";
import {
  GripVerticalIcon,
  ChevronDownIcon,
  PencilIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  Trash2Icon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import {
  createContext,
  Fragment,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { Link, type LinkProps } from "@/components/link";
import { NativeSelect } from "@/components/native-select";
import { InlineOfferField } from "@/components/plugins/accounting/inline-field";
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
  offerAddressee,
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
        <div className="group/position flex items-center print:contents">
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
          <div className="pointer-events-none absolute z-10 ms-6 rounded-md bg-card opacity-0 shadow-sm group-focus-within/position:pointer-events-auto group-focus-within/position:opacity-100 group-hover/position:pointer-events-auto group-hover/position:opacity-100 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100 print:hidden">
            {[
              {
                label: labels.up,
                Icon: ArrowUpIcon,
                move: controls.moveUp,
              },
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

export function changeDefaultTax(rows: Row[], prior: number, next: number) {
  return rows.map((r) =>
    scaled(r.taxBps, 2) === prior ? { ...r, taxBps: String(next / 100) } : r,
  );
}
export type Collaborator = { id: string; name: string };
type Row = ReturnType<typeof editLine>;
type LineEdit = Row & {
  version?: number;
  otherMode?: Pick<Row, "billableMinutes" | "quantityMilli" | "unit" | "collaboratorId">;
};
function GroupPicker({
  labels: l,
  sections,
  value,
  change,
}: {
  labels: LineLabels;
  sections: string[];
  value?: string;
  change: (section?: string) => void;
}) {
  const [custom, setCustom] = useState(false);
  const choices = value && !custom && !sections.includes(value) ? [...sections, value] : sections;
  return (
    <div className="col-span-2">
      <label>
        {l.section}
        <select
          className={inputClass}
          aria-label={l.section}
          value={custom ? "new" : value ? String(choices.indexOf(value)) : ""}
          onChange={(e) => {
            const key = e.target.value;
            setCustom(key === "new");
            change(key === "new" || key === "" ? undefined : choices[Number(key)]);
          }}
        >
          <option value="">— {l.noGroup}</option>
          {choices.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
          <option value="new">+ {l.newGroup}</option>
        </select>
      </label>
      {custom && (
        <input
          className={inputClass + " mt-2"}
          aria-label={l.newGroup}
          placeholder={l.newGroup}
          required
          pattern=".*\S.*"
          maxLength={300}
          value={value ?? ""}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </div>
  );
}
function DurationFields({
  minutes,
  onChange,
  french,
  unit,
}: {
  minutes: string;
  onChange: (value: string) => void;
  french: boolean;
  unit: string;
}) {
  const [hours, setHours] = useState<string | null>(null);
  return (
    <>
      <label>
        {french ? "Durée" : "Duration"}
        <input
          className={inputClass}
          required
          type="number"
          min={0}
          aria-label={french ? "Durée" : "Duration"}
          step={hours === null ? 1 : "any"}
          value={hours ?? minutes}
          onChange={(e) => {
            const v = e.target.value;
            if (hours === null) onChange(v);
            else {
              setHours(v);
              onChange(v === "" ? "" : String(Math.round(Number(v) * 60)));
            }
          }}
        />
        {hours !== null && minutes !== "" && (
          <span className="text-xs text-muted-foreground">{minutes} min</span>
        )}
      </label>
      <label>
        {unit}
        <select
          className={inputClass}
          aria-label={unit}
          value={hours === null ? "min" : "h"}
          onChange={(e) =>
            setHours(
              e.target.value === "min"
                ? null
                : minutes === ""
                  ? ""
                  : String(Number((Number(minutes) / 60).toFixed(6))),
            )
          }
        >
          <option value="min">Minutes</option>
          <option value="h">{french ? "Heures" : "Hours"}</option>
        </select>
      </label>
    </>
  );
}
function UnitField({
  choices,
  value,
  onChange,
  label,
  french,
}: {
  choices: string[];
  value: string;
  onChange: (unit: string) => void;
  label: string;
  french: boolean;
}) {
  const [custom, setCustom] = useState(!choices.includes(value));
  const other = french ? "Autre unité" : "Other unit";
  return (
    <div className="min-w-0">
      <label>
        {label}
        <select
          className={inputClass}
          aria-label={label}
          value={custom ? "" : value}
          onChange={(e) => {
            setCustom(!e.target.value);
            onChange(e.target.value);
          }}
        >
          {choices.map((u) => (
            <option key={u}>{u}</option>
          ))}
          <option value="">{other}</option>
        </select>
      </label>
      {custom && (
        <input
          aria-label={other}
          className={inputClass + " mt-2"}
          placeholder={other}
          maxLength={64}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
type LineLabels = typeof offerLabels &
  Pick<typeof offerEditorLabels, "cancel" | "reorderLine" | "close" | "dialogConflict">;
function Person({
  people,
  value,
  onChange,
  label,
}: {
  people: readonly Collaborator[];
  value?: string;
  onChange?: (id?: string) => void;
  label: string;
}) {
  const name = people.find((p) => p.id === value)?.name;
  return onChange ? (
    <select
      aria-label={label}
      className="max-w-full cursor-pointer rounded-sm bg-transparent py-1 text-primary hover:bg-accent"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <option value="">—</option>
      {value && !name && (
        <option value={value} disabled>
          —
        </option>
      )}
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  ) : (
    <span>{name ?? "—"}</span>
  );
}
/** Current document rate for catalog pickers rendered inside the line dialog. */
export const AccountingTaxContext = createContext(0);

export function AccountingLineTable({
  rows,
  version,
  labels: l,
  locale,
  currency,
  totals,
  people = [],
  update,
  disabled,
  productPicker,
  terms,
  discount,
  defaultTax,
  onDiscount,
  onTax,
}: {
  rows: Row[];
  version?: number;
  labels: LineLabels;
  locale: string;
  currency: string;
  totals?: ReturnType<typeof documentTotals>;
  people?: readonly Collaborator[];
  update?: (change: (lines: Row[]) => Row[]) => void;
  disabled?: boolean;
  productPicker?: OfferEditorProps["renderProductPicker"];
  terms?: ReactNode;
  discount: string;
  defaultTax: number;
  onDiscount?: (value: string) => void;
  onTax?: (value: number) => void;
}) {
  const { digits, format: money, formatAmount } = moneyFormatter(currency, locale);
  const descriptionInput = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [editing, setEditing] = useState<LineEdit | null>(null);
  const stale = !!editing && editing.version !== version;
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const order = useAccountingLineOrder(rows, (change) => update?.(change), !!disabled || !update);
  const parsed = rows.map((row) => readLine(row, digits));
  const amounts = parsed.map((line) =>
    accountingLineSchema.safeParse({ ...line, description: "—" }).success
      ? lineAmounts(line).net
      : undefined,
  );
  const showPerson = people.length > 0 && rows.some((row) => row.billableMinutes !== undefined);
  const [activeColumn, setActiveColumn] = useState<string>();
  const showDiscount = activeColumn === "discount" || parsed.some((row) => row.discountBps !== 0);
  const showTax = activeColumn === "tax" || parsed.some((row) => row.taxBps !== defaultTax);
  const editable = update && !disabled;
  const chunks = new Map<string, Row[]>();
  const keys: string[] = [];
  rows.forEach((row, i) => {
    const key = i === 0 || row.section !== rows[i - 1].section ? row.key : keys[i - 1];
    keys.push(key);
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key)!.push(row);
  });
  const heads = rows.filter((r, i) => keys[i] === r.key);
  const groupOrder = useAccountingLineOrder(
    heads,
    (change) => update?.(() => change(heads).flatMap((head) => chunks.get(head.key) ?? [])),
    !editable,
    true,
  );
  const ghost = groupOrder.ghost ?? order.ghost;
  const french = !!locale?.startsWith("fr");
  const unitChoices = [
    ...(french
      ? [
          "pièce",
          "jour",
          "forfait",
          "bloc",
          "mois",
          "déplacement",
          "lot",
          "paire",
          "boîte",
          "palette",
          "semaine",
          "année",
          "demi-journée",
          "nuit",
          "trajet",
        ]
      : [
          "pc",
          "d",
          "flat",
          "block",
          "month",
          "trip",
          "lot",
          "pair",
          "box",
          "pallet",
          "week",
          "year",
          "half-day",
          "night",
        ]),
    "min",
    "h",
    "mm",
    "cm",
    "m",
    "km",
    "m²",
    "m³",
    "g",
    "kg",
    "t",
    "mL",
    "L",
  ];
  function manual() {
    const line = { ...emptyLine(), unit: unitChoices[0], taxBps: defaultTax };
    setEditing({ ...editLine(line, digits, crypto.randomUUID()), version });
  }
  const sections = Array.from(new Set(rows.map((r) => r.section).filter((v): v is string => !!v)));
  const existing = editing && rows.some((row) => row.key === editing.key);
  const timed = editing?.billableMinutes !== undefined;
  const validated = editing && accountingLineSchema.safeParse(readLine(editing, digits));
  const groups = new Map<number, { count: number; net: number }>();
  let start = 0;
  rows.forEach((row, i) => {
    if (row.section) {
      if (rows[i - 1]?.section !== row.section) start = i;
      const group = groups.get(start) ?? { count: 0, net: 0 };
      group.count++;
      group.net += amounts[i] ?? NaN;
      groups.set(start, group);
    }
  });
  function patch(row: Row, change: Partial<Row>) {
    update?.((lines) =>
      lines.map((item) => (item.key === row.key ? { ...item, ...change } : item)),
    );
  }
  const columns =
    5 + Number(showDiscount) + Number(showTax) + Number(showPerson) + Number(!!update);
  const [taxText, setTaxText] = useState<string>();
  return (
    <>
      <div className="overflow-x-auto print:overflow-visible">
        <table
          className={cn(tableClass, "not-print:table-fixed print:min-w-0! print:table-auto")}
          style={{
            minWidth:
              673 +
              Number(showPerson) * 144 +
              Number(showTax) * 76 +
              Number(showDiscount) * 92 +
              "px",
          }}
          aria-label={l.lines}
        >
          <colgroup className="print:hidden">
            <col className="w-12" />
            <col />
            {showPerson && <col className="w-36" />}
            <col className="w-32" />
            <col className="w-36" />
            {showDiscount && <col className="w-24" />}
            {showTax && <col className="w-20" />}
            <col className="w-32" />
            {update && <col className="w-12" />}
          </colgroup>
          <thead>
            <tr className={tableRowClass}>
              <th scope="col" className={tableHeaderClass}>
                <span className="sr-only">{l.position}</span>
                <span aria-hidden="true">№</span>
              </th>
              <th scope="col" className={tableHeaderClass}>
                {l.description}
              </th>
              {showPerson && (
                <th scope="col" className={cn(tableHeaderClass, "print:hidden")}>
                  {l.collaborator}
                </th>
              )}
              {[
                l.quantity,
                l.price + " (" + currency + ")",
                ...(showDiscount ? [l.discount] : []),
                ...(showTax ? [l.tax] : []),
                l.net + " (" + currency + ")",
              ].map((label) => (
                <th
                  key={label}
                  scope="col"
                  className={cn(tableHeaderClass, numericColumnClass, "whitespace-normal")}
                >
                  {label}
                </th>
              ))}
              {update && (
                <th scope="col" className={cn(tableActionHeaderClass, "print:hidden")}>
                  <span className="sr-only">{l.actions}</span>
                  <IconButton
                    label={l.add}
                    disabled={disabled}
                    variant="primary"
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      manual();
                    }}
                  >
                    <PlusIcon />
                  </IconButton>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const time = row.billableMinutes !== undefined;
              const section = row.section;
              const group = groups.get(i);
              const closed = !!section && collapsed.includes(section);
              function field(name: keyof Row, label: string, display?: string) {
                return (
                  <InlineOfferField
                    contentEditable
                    label={label + " " + (i + 1)}
                    value={row[name] ?? ""}
                    display={display}
                    type={
                      name === "description" ? "textarea" : name === "unit" ? "text" : "decimal"
                    }
                    maxLength={name === "description" ? 2000 : name === "unit" ? 64 : undefined}
                    onChange={
                      editable
                        ? (v) =>
                            patch(row, {
                              [name]:
                                name === "unit" || name === "description" ? v : v.replace(",", "."),
                            })
                        : undefined
                    }
                  />
                );
              }
              return (
                <Fragment key={`${version ?? ""}-${row.key}`}>
                  {section && group && rows[i - 1]?.section !== section && (
                    <tr
                      data-group-key={row.key}
                      className={cn("bg-primary/5", groupOrder.rowClass(row.key))}
                    >
                      <th scope="rowgroup" colSpan={columns} className="text-start">
                        <div className="flex items-center">
                          {editable && heads.length > 1 && (
                            <button
                              type="button"
                              aria-label={l.section + " " + section}
                              className="ms-1 cursor-grab touch-none rounded p-2 text-muted-foreground hover:bg-primary/10 active:cursor-grabbing print:hidden"
                              {...groupOrder.controls(row.key, heads.indexOf(row)).handle}
                            >
                              <GripVerticalIcon className="size-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-2 text-primary"
                            aria-expanded={!closed}
                            onClick={() =>
                              setCollapsed((old) =>
                                closed ? old.filter((v) => v !== section) : [...old, section],
                              )
                            }
                          >
                            <ChevronDownIcon
                              className={cn("size-4 print:hidden", closed && "-rotate-90")}
                            />
                            {section}
                            <span className="font-normal text-muted-foreground">{group.count}</span>
                            <span className="ms-auto tabular-nums">
                              {Number.isFinite(group.net) ? money(group.net) : "—"}
                            </span>
                          </button>
                        </div>
                      </th>
                    </tr>
                  )}
                  <tr
                    data-group-key={keys[i]}
                    data-line-key={row.key}
                    className={cn(
                      tableRowClass,
                      "group/offer-line",
                      closed && "not-print:hidden",
                      order.rowClass(row.key),
                    )}
                  >
                    <AccountingLinePosition
                      position={i + 1}
                      labels={l}
                      controls={update ? order.controls(row.key, i) : undefined}
                    />
                    <td
                      className={cn(
                        tableCellClass,
                        "min-w-36 wrap-anywhere whitespace-normal print:min-w-0",
                      )}
                    >
                      {field("description", l.description)}
                    </td>
                    {showPerson && (
                      <td className={cn(tableCellClass, "print:hidden")}>
                        {time && (
                          <Person
                            people={people}
                            label={l.collaborator + " " + (i + 1)}
                            value={row.collaboratorId}
                            onChange={
                              editable ? (id) => patch(row, { collaboratorId: id }) : undefined
                            }
                          />
                        )}
                      </td>
                    )}
                    <td className={cn(tableCellClass, numericColumnClass)}>
                      <div className="flex items-center justify-end gap-1">
                        {field(time ? "billableMinutes" : "quantityMilli", l.quantity)}
                        {time ? (
                          editable ? (
                            <button
                              type="button"
                              className="border-b border-dashed border-primary/50 text-primary"
                              onClick={(e) => {
                                opener.current = e.currentTarget;
                                setEditing({ ...row, version });
                              }}
                              aria-label={l.billingMode + " " + (i + 1)}
                            >
                              min
                            </button>
                          ) : (
                            "min"
                          )
                        ) : (
                          field("unit", l.unit, row.unit || (update ? "—" : ""))
                        )}
                      </div>
                    </td>
                    <td className={cn(tableCellClass, numericColumnClass)}>
                      {field(
                        "priceMinor",
                        l.price,
                        amounts[i] === undefined
                          ? row.priceMinor
                          : formatAmount(parsed[i].priceMinor),
                      )}
                      {time || row.unit ? (
                        <span
                          className="ms-1 inline-block w-11 truncate text-start align-middle text-xs text-muted-foreground"
                          title={time ? "h" : row.unit}
                        >
                          /{time ? "h" : row.unit}
                        </span>
                      ) : (
                        <span className="ms-1 inline-block w-11" />
                      )}
                    </td>
                    {showDiscount && (
                      <td
                        onFocus={() => setActiveColumn("discount")}
                        onBlur={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget))
                            setActiveColumn(undefined);
                        }}
                        className={cn(tableCellClass, numericColumnClass)}
                      >
                        {field("discountBps", l.discount, row.discountBps + " %")}
                      </td>
                    )}
                    {showTax && (
                      <td
                        onFocus={() => setActiveColumn("tax")}
                        onBlur={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget))
                            setActiveColumn(undefined);
                        }}
                        className={cn(tableCellClass, numericColumnClass)}
                      >
                        {field("taxBps", l.tax, row.taxBps + " %")}
                      </td>
                    )}
                    <td className={cn(tableCellClass, numericColumnClass)}>
                      {amounts[i] === undefined ? "—" : formatAmount(amounts[i])}
                    </td>
                    {update && (
                      <td className={cn(tableActionCellClass, "print:hidden")}>
                        <IconButton
                          label={l.edit + " " + (i + 1)}
                          variant="secondary"
                          disabled={disabled}
                          onClick={(e) => {
                            opener.current = e.currentTarget;
                            setEditing({ ...row, version });
                          }}
                        >
                          <PencilIcon />
                        </IconButton>
                      </td>
                    )}
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {ghost && (
        <div
          className="pointer-events-none fixed z-50 max-w-64 truncate rounded-lg border border-primary bg-card px-3 py-2 text-sm shadow-lg"
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
        >
          {
            rows.find((row) => row.key === ghost.key)?.[
              groupOrder.ghost ? "section" : "description"
            ]
          }
        </div>
      )}
      <div className="grid gap-6 text-sm md:grid-cols-2">
        <div>{terms}</div>
        <div className="w-full max-w-md justify-self-end">
          {update && (
            <div className="mb-5 grid grid-cols-2 gap-3 print:hidden">
              <label>
                {l.globalDiscount}
                <input
                  type="number"
                  className={lineInputClass}
                  disabled={disabled}
                  min={0}
                  max={100}
                  step=".01"
                  value={discount}
                  onChange={(e) => onDiscount?.(e.target.value)}
                />
              </label>
              <label>
                {l.defaultTax}
                <input
                  type="number"
                  className={lineInputClass}
                  disabled={disabled}
                  min={0}
                  max={100}
                  step=".01"
                  value={taxText ?? defaultTax / 100}
                  onChange={(e) => setTaxText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const next = scaled(e.target.value, 2);
                    if (e.target.validity.valid && Number.isFinite(next) && next !== defaultTax)
                      onTax?.(next);
                    setTaxText(undefined);
                  }}
                />
              </label>
            </div>
          )}
          {totals && (
            <dl aria-label={l.totals} className="space-y-3 tabular-nums">
              {(
                [
                  [l.subtotal, totals.net + totals.discount],
                  [l.globalDiscount, totals.discount ? -totals.discount : 0],
                  ...(totals.discount ? [[l.net, totals.net]] : []),
                  ...totals.taxes.map((t) => [l.taxAmount + " " + t.rate / 100 + " %", t.amount]),
                  ...(totals.adjustment ? [[l.adjustment, totals.adjustment]] : []),
                  [l.gross, totals.gross],
                ] as [string, number][]
              ).map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 last:border-t last:border-border last:pt-3 last:text-base last:font-bold"
                >
                  <dt>{label}</dt>
                  <dd>
                    {label === l.adjustment && value > 0 ? "+" : ""}
                    {money(value)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
      <Dialog.Root
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
          <Dialog.Popup
            initialFocus={descriptionInput}
            finalFocus={opener}
            className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(35rem,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xl"
          >
            {editing && (
              <form
                className="grid grid-cols-2 gap-4 text-sm [&_label]:min-w-0 [&_label>input]:mt-1 [&_label>select]:mt-1 [&_label>textarea]:mt-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!editable || stale || !validated?.success) return;
                  const next = editLine(validated.data, digits, editing.key);
                  update((lines) => {
                    const others = lines.filter((r) => r.key !== next.key);
                    if (
                      existing &&
                      editing.section === rows.find((r) => r.key === next.key)?.section
                    )
                      return lines.map((r) => (r.key === next.key ? next : r));
                    const last = others.map((r) => r.section).lastIndexOf(next.section);
                    const insertAt = last >= 0 ? last + 1 : next.section ? others.length : 0;
                    others.splice(insertAt, 0, next);
                    return others;
                  });
                  setCollapsed((old) => old.filter((s) => s !== next.section));
                  setEditing(null);
                }}
              >
                <div className="col-span-2 flex items-center justify-between">
                  <Dialog.Title className="text-xl font-semibold">
                    {existing ? l.edit : l.add}
                  </Dialog.Title>
                  <Dialog.Close render={<IconButton label={l.close} variant="outline" />}>
                    <XIcon />
                  </Dialog.Close>
                </div>
                {stale && (
                  <p role="alert" className="col-span-2 text-destructive">
                    {l.dialogConflict}
                  </p>
                )}
                {!existing && !stale && productPicker && (
                  <div className="col-span-2">
                    <AccountingTaxContext.Provider value={defaultTax}>
                      {productPicker(
                        (line) =>
                          setEditing({ ...editLine(line, digits, crypto.randomUUID()), version }),
                        defaultTax,
                      )}
                    </AccountingTaxContext.Provider>
                  </div>
                )}
                <fieldset className="col-span-2">
                  <legend className="mb-2 font-medium">{l.billingMode}</legend>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-primary/5 p-1">
                    {[false, true].map((hourly) => (
                      <Button
                        key={String(hourly)}
                        type="button"
                        variant={timed === hourly ? "primary" : "secondary"}
                        className={timed === hourly ? "font-semibold" : "text-foreground"}
                        aria-pressed={timed === hourly}
                        onClick={() => {
                          if (hourly === timed) return;
                          const { billableMinutes, quantityMilli, unit, collaboratorId } = editing;
                          setEditing({
                            ...editing,
                            ...(editing.otherMode ?? {
                              billableMinutes: hourly ? "60" : undefined,
                              quantityMilli: "1",
                              unit: hourly ? "h" : unitChoices[0],
                              collaboratorId: undefined,
                            }),
                            otherMode: { billableMinutes, quantityMilli, unit, collaboratorId },
                          });
                        }}
                      >
                        {hourly ? l.service : l.units}
                      </Button>
                    ))}
                  </div>
                </fieldset>
                <label className="col-span-2">
                  {l.description}
                  <textarea
                    rows={1}
                    required
                    maxLength={2000}
                    className={cn(inputClass, "min-h-10 py-2")}
                    ref={descriptionInput}
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </label>
                <div
                  className={cn(
                    "col-span-2 grid grid-cols-2 items-start gap-3",
                    timed && people.length > 0 && "sm:grid-cols-[1fr_1fr_1.45fr]",
                  )}
                >
                  {timed ? (
                    <>
                      <DurationFields
                        key={editing.key}
                        minutes={editing.billableMinutes ?? ""}
                        unit={l.unit}
                        french={french}
                        onChange={(v) => setEditing({ ...editing, billableMinutes: v })}
                      />
                      {people.length > 0 && (
                        <label className="col-span-2 grid gap-1 sm:col-span-1">
                          {l.collaborator}
                          <div className="flex h-10 items-center rounded-lg border border-input px-2 [&>select]:w-full">
                            <Person
                              people={people}
                              label={l.collaborator}
                              value={editing.collaboratorId}
                              onChange={(id) => setEditing({ ...editing, collaboratorId: id })}
                            />
                          </div>
                        </label>
                      )}
                    </>
                  ) : (
                    <>
                      <label>
                        {french ? "Quantité" : l.quantity}
                        <input
                          required
                          className={inputClass}
                          type="number"
                          min={0}
                          step={0.001}
                          value={editing.quantityMilli}
                          onChange={(e) =>
                            setEditing({ ...editing, quantityMilli: e.target.value })
                          }
                        />
                      </label>
                      <UnitField
                        key={editing.key}
                        choices={unitChoices}
                        value={editing.unit}
                        label={l.unit}
                        french={french}
                        onChange={(v) => setEditing({ ...editing, unit: v })}
                      />
                    </>
                  )}
                </div>{" "}
                <GroupPicker
                  key={editing.key}
                  labels={l}
                  sections={sections}
                  value={editing.section}
                  change={(section) => setEditing({ ...editing, section })}
                />
                <div className="col-span-2 grid grid-cols-[1.5fr_1fr_1fr] items-end gap-3">
                  {(
                    [
                      ["priceMinor", l.price + " (" + currency + (timed ? "/h" : "") + ")", digits],
                      ["discountBps", l.discount, 2],
                      ["taxBps", l.tax, 2],
                    ] as const
                  ).map(([key, label, precision]) => (
                    <label className="min-w-0" key={key}>
                      {label}
                      <input
                        className={inputClass}
                        required
                        type="number"
                        min={0}
                        max={key.endsWith("Bps") ? 100 : undefined}
                        step={10 ** -precision}
                        value={editing[key]}
                        onChange={(e) => setEditing({ ...editing, [key]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <div className="col-span-2 flex justify-end gap-2 border-t border-border pt-4">
                  {existing && (
                    <IconButton
                      label={l.remove}
                      variant="destructive"
                      className="me-auto"
                      disabled={!editable || stale}
                      onClick={() => {
                        update?.((lines) => lines.filter((r) => r.key !== editing.key));
                        setEditing(null);
                      }}
                    >
                      <Trash2Icon />
                    </IconButton>
                  )}
                  <Button type="button" onClick={() => setEditing(null)}>
                    {l.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={!editable || stale || !validated?.success}
                  >
                    {l.applyLine}
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
export interface OfferEditorProps {
  collaborators?: readonly Collaborator[];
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
  renderProductPicker?: (add: (line: AccountingLine) => void, defaultTaxBps: number) => ReactNode;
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
  currency: defaultCurrency,
  locale,

  backHref,
  getCustomerHref,
  onSave,
  onDelete,
  collaborators,
  renderProductPicker,
  labels,
  linkComponent: A = Link,
}: Omit<OfferEditorProps, "record" | "today"> & {
  record?: Pick<Offer, "id" | "number" | "version" | "customerId" | "currency">;
  defaultValues: OfferInput;
  formatNumber: (value: number) => string;
}) {
  const l = { ...offerLabels, ...offerEditorLabels, ...labels };
  const currency = record?.currency ?? defaultCurrency;
  const { digits } = moneyFormatter(currency, locale);
  const [base] = useState(() => ({
    version: record?.version,
    values: defaultValues,
  }));
  const [values, setValues] = useState(base.values);
  const [discount, setDiscount] = useState(String((base.values.pricing?.discountBps ?? 0) / 100));
  const pricing = { ...values.pricing, discountBps: scaled(discount || "0", 2) };
  const [lines, setLines] = useState(() =>
    base.values.lines.map((line, i) => editLine(line, digits, String(i))),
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
  const defaultTax = values.pricing?.defaultTaxBps ?? (currency === "CHF" ? 810 : 0);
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
            recipient={customer && offerAddressee(customer, values.address)}
            customerHref={customer && !values.address ? getCustomerHref(customer.id) : undefined}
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
          <label className="block text-sm">
            {l.notes}
            <textarea
              className={cn(inputClass, "h-auto py-2")}
              maxLength={5000}
              value={values.notes}
              onChange={(e) => setValues({ ...values, notes: e.target.value })}
            />
          </label>
          <AccountingLineTable
            rows={lines}
            labels={l}
            locale={locale}
            currency={currency}
            people={collaborators}
            update={setLines}
            disabled={pending}
            productPicker={renderProductPicker}
            discount={discount}
            onDiscount={setDiscount}
            defaultTax={defaultTax}
            onTax={(next) => {
              setValues({ ...values, pricing: { ...values.pricing, defaultTaxBps: next } });
              setLines((old) => changeDefaultTax(old, defaultTax, next));
            }}
            totals={
              parsed.every((line) => accountingLineSchema.safeParse(line).success) &&
              pricingPolicySchema.safeParse(pricing).success
                ? documentTotals(parsed, currency, pricing)
                : undefined
            }
            terms={
              <label>
                {l.terms}
                <textarea
                  className={cn(inputClass, "h-auto py-2")}
                  maxLength={5000}
                  value={values.terms}
                  onChange={(e) => setValues({ ...values, terms: e.target.value })}
                />
              </label>
            }
          />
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
