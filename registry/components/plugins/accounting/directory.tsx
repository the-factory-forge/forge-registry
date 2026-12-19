"use client";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import type { ReactNode, ComponentType } from "react";

import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link, type LinkProps } from "@/components/link";
import { useLoadingActivity, LoadingTableRows } from "@/components/loading-indicator";
import type { OfferLabels } from "@/components/plugins/accounting/offers/labels";
import type { OfferRow } from "@/components/plugins/accounting/offers/model";
import { moneyFormatter } from "@/components/plugins/accounting/pricing";
import { ErrorBadge, LoadingBadge } from "@/components/status";
import { TablePagination, type TablePaginationProps } from "@/components/table-pagination";
import { TableSearch } from "@/components/table-search";
import { TableSortHeader, useTableSort, type TableSortProps } from "@/components/table-sort";
import { TableStatusFilter } from "@/components/table-status-filter";
import { primaryClass, iconButtonClass } from "@/components/utils/table-controls";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableCellClass,
  tableClass,
  tablePanelClass,
  tableRowClass,
  tableHeaderClass,
} from "@/components/utils/table-styles";
export interface DirectoryControls<S extends string, F extends string> extends TableSortProps<F> {
  search: string;
  onSearchChange: (v: string) => void;
  status?: S;
  onStatusChange: (v: S | undefined) => void;
  customerId?: string;
  createHref?: string;
  getCustomerHref: (id: string) => string;
  locale: string;
  pagination: TablePaginationProps;
  loading?: boolean;
  error?: string;
  linkComponent?: ComponentType<LinkProps>;
}
interface DirectoryProps<S extends string, F extends string> extends DirectoryControls<S, F> {
  rows: readonly (Omit<OfferRow, "status"> & { status: S; outstanding?: number })[];
  getDocumentHref: (id: string) => string;
  labels: OfferLabels;
  sortFields: readonly F[];
  defaultSort: { field: F; direction: "desc" };
  fieldLabels: Record<F, string>;
  endDateField: F;
  directoryKey: string;
  options: { value: S; label: string; className: string }[];
  badge: (status: S) => ReactNode;
  formatNumber: (value: number) => string;
  showOutstanding?: boolean;
}
export function AccountingDirectory<S extends string, F extends string>(
  props: DirectoryProps<S, F>,
) {
  const { rows, customerId, locale, linkComponent: A = Link } = props;
  const l = props.labels;
  useLoadingActivity(!!props.loading);
  const headers = useTableSort(props, props.defaultSort, undefined, {
    key: (customerId ? "customer-" : "") + props.directoryKey,
    fields: props.sortFields,
  });
  const columns = [
    "number",
    "title",
    ...(customerId ? [] : ["customer"]),
    "date",
    props.endDateField,
    "status",
    "net",
    "gross",
    ...(props.showOutstanding ? ["outstanding"] : []),
    "emailStatus",
  ] as const;
  const visible = customerId ? rows.filter((r) => r.customerId === customerId) : rows;
  return (
    <section className={tablePanelClass}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">{l.offers}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <TableSearch value={props.search} onValueChange={props.onSearchChange} label={l.search} />
          <TableStatusFilter
            status={props.status}
            onChange={props.onStatusChange}
            label={l.filterByStatus}
            allLabel={l.all}
            options={props.options}
          />
          {props.createHref && (
            <A href={props.createHref} className={primaryClass}>
              <PlusIcon />
              {l.create}
            </A>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <DataTable
          className={tableClass}
          aria-label={l.offers}
          aria-busy={!!props.loading}
          data={visible}
          getRowId={(r) => r.id}
          columns={[
            ...columns.map((c) => {
              const field = props.sortFields.find((f) => f === c);
              return tableColumn(
                c,
                field ? (
                  <TableSortHeader
                    {...headers}
                    field={field}
                    label={props.fieldLabels[field]}
                    className={field === "net" || field === "gross" ? "text-right" : undefined}
                  />
                ) : (
                  <th scope="col" className={tableHeaderClass}>
                    {c === "customer" ? l.customer : l.emailStatus}
                  </th>
                ),
              );
            }),
            tableColumn(
              "actions",
              <th scope="col" className={tableActionHeaderClass}>
                {l.actions}
              </th>,
            ),
          ]}
          caption={
            props.loading &&
            !!visible.length && (
              <caption className="caption-bottom py-2 text-end">
                <LoadingBadge label={l.loading} />
              </caption>
            )
          }
          headerRowClassName={tableRowClass}
          afterRows={
            props.loading && !visible.length && !props.error ? (
              <LoadingTableRows columns={columns.length + 1} label={l.loading} />
            ) : (
              (!visible.length || props.error) && (
                <tr>
                  <td colSpan={columns.length + 1} className="p-6 text-center">
                    {props.error ? (
                      <ErrorBadge>{props.error}</ErrorBadge>
                    ) : (
                      <output>{l.empty}</output>
                    )}
                  </td>
                </tr>
              )
            )
          }
        >
          {(r) => {
            const money = moneyFormatter(r.currency, locale).format;
            return (
              <tr className={tableRowClass}>
                <td className={tableCellClass}>
                  <A className="font-medium underline" href={props.getDocumentHref(r.id)}>
                    {props.formatNumber(r.number)}
                  </A>
                </td>
                <th
                  scope="row"
                  className={tableCellClass + " max-w-72 truncate text-left font-medium"}
                  title={r.title}
                >
                  {r.title}
                </th>
                {!customerId && (
                  <td className={tableCellClass}>
                    <A
                      href={props.getCustomerHref(r.customerId)}
                      className="block max-w-72 truncate underline"
                      title={r.customer}
                    >
                      {r.customer}
                    </A>
                    {r.recipientName && (
                      <span
                        className="block max-w-72 truncate text-xs text-muted-foreground"
                        title={r.recipientName}
                      >
                        {l.recipient} · {r.recipientName}
                      </span>
                    )}
                  </td>
                )}
                <td className={tableCellClass}>{r.date}</td>
                <td className={tableCellClass}>{r.validUntil}</td>
                <td className={tableCellClass}>{props.badge(r.status)}</td>
                {[r.net, r.gross, ...(props.showOutstanding ? [r.outstanding!] : [])].map(
                  (v, i) => (
                    <td
                      key={i}
                      className={tableCellClass + " text-right whitespace-nowrap tabular-nums"}
                    >
                      {money(v)}
                    </td>
                  ),
                )}
                <td className={tableCellClass}>{r.sent ? l.sent : l.unsent}</td>
                <td className={tableActionCellClass}>
                  <IconTooltip label={r.title}>
                    <A
                      aria-label={r.title}
                      className={iconButtonClass}
                      href={props.getDocumentHref(r.id)}
                    >
                      <ChevronRightIcon aria-hidden="true" />
                    </A>
                  </IconTooltip>
                </td>
              </tr>
            );
          }}
        </DataTable>
      </div>
      <TablePagination {...props.pagination} />
    </section>
  );
}
