"use client";

import { FolderKanbanIcon, PencilIcon, PlusIcon, UserRoundIcon } from "lucide-react";
import { useMemo, useRef } from "react";

import { ActionToastProvider } from "@/components/action-toast";
import { BackLink, PageBreadcrumb } from "@/components/back-link";
import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link } from "@/components/link";
import { LoadingBadge, LoadingSkeleton, useLoadingActivity } from "@/components/loading-indicator";
import { CustomerForm } from "@/components/plugins/customers/customer-form";
import { customerLabels } from "@/components/plugins/customers/labels";
import {
  CUSTOMER_SORT_FIELDS,
  customerDefaultSort,
  type CustomerSortField,
} from "@/components/plugins/customers/types";
import type {
  CustomerDetailPageLoadingProps,
  CustomerDetailPageProps,
  CustomerNewPageProps,
  CustomerSection,
  CustomersPageProps,
} from "@/components/plugins/customers/types";
import {
  cardClass,
  CustomerActionButton,
  CustomerAvatar,
  CustomerStatusBadge,
  iconButtonClass,
  primaryButtonClass,
} from "@/components/plugins/customers/ui";
import { customerDisplayName } from "@/components/plugins/customers/utils";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { TableSearch } from "@/components/table-search";
import {
  TableBulkDelete,
  TableSelectionCheckbox,
  useTableSelection,
} from "@/components/table-selection";
import { TableSortHeader, useTableSort } from "@/components/table-sort";
import { TableStatusFilter, useTableStatusFilter } from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import { sortTableRows } from "@/components/utils/table-sort-state";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableActionsClass,
  tableCellClass,
  tableClass,
  tableHeaderClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

export type {
  Customer,
  CustomerFormValues,
  CustomerCreateValues,
  CustomerSection,
  CustomersPageProps,
  CustomerDetailPageLoadingProps,
  CustomerDetailPageProps,
  CustomerNewPageProps,
} from "@/components/plugins/customers/types";
export type { CustomersLabels } from "@/components/plugins/customers/labels";

const pageClass = "mx-auto w-full min-w-0 space-y-6 px-4 py-8 text-foreground";

function CustomersPageContent({
  customers: suppliedCustomers,
  search,
  onSearchChange,
  loading = false,
  error: loadError,
  createHref,
  getCustomerHref,
  onDelete,
  onSetVerified,
  onImpersonate,
  toolbar,
  syncColumn,
  className,
  labels: overrides,
  linkComponent: CustomerLink = Link,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  ...sortProps
}: CustomersPageProps) {
  const statusFilter = useTableStatusFilter({
    statusFilter: controlledStatus,
    onStatusFilterChange,
  });
  const { status } = statusFilter;
  useLoadingActivity(loading);
  const labels = { ...customerLabels, ...overrides };
  const order = useTableSort<CustomerSortField>(
    sortProps,
    customerDefaultSort,
    (field) => field !== "sync" || !!syncColumn?.sortValue,
    { owner: "customers", key: "directory", legacyKey: "customers", fields: CUSTOMER_SORT_FIELDS },
  );
  const optimistic = useOptimisticAction(suppliedCustomers);
  const root = useRef<HTMLElement>(null);
  const deletion = useRecordDeletion({
    items: status
      ? optimistic.value.filter((customer) => customer.emailVerified === (status === "verified"))
      : optimistic.value,
    scope: JSON.stringify([search, status]),
    getName: customerDisplayName,
    onDelete,
    label: labels.deleteCustomer,
    labels,
    disabled: loading || !!loadError || optimistic.pending,
    returnFocus: root,
    className: "max-w-md",
  });
  const customers = useMemo(
    () =>
      sortTableRows(
        deletion.items,
        order.value ?? order.defaultSort,
        (customer, field) => {
          switch (field) {
            case "name":
              return customerDisplayName(customer);
            case "email":
              return customer.email;
            case "status":
              return customer.emailVerified ? labels.verified : labels.unverified;
            case "sync":
              return syncColumn?.sortValue?.(customer);
          }
        },
        (customer) => customer.id,
      ),
    [
      deletion.items,
      order.value,
      order.defaultSort,
      labels.verified,
      labels.unverified,
      syncColumn,
    ],
  );
  const selectable = onDelete ? customers : [];
  const selection = useTableSelection(selectable, JSON.stringify([search, status]));
  const selectionDisabled =
    loading || !!loadError || optimistic.pending || deletion.pending || selection.pending;
  const error = loadError || (optimistic.error ? labels.actionError : undefined);
  return (
    <div className={cn(pageClass, className)}>
      <section
        ref={root}
        tabIndex={-1}
        className={cn(tablePanelClass, "space-y-5 focus-visible:ring-2 focus-visible:ring-ring")}
        aria-label={labels.title}
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="text-base font-semibold">{labels.title}</h1>
            {labels.description && (
              <p className="text-sm text-muted-foreground">{labels.description}</p>
            )}
          </div>
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            <TableSearch
              value={search}
              onValueChange={onSearchChange}
              label={labels.search}
              placeholder={labels.searchPlaceholder}
              clearLabel={labels.clearSearch}
            />
            {toolbar}
            <TableStatusFilter
              {...statusFilter}
              label={labels.filterByStatus}
              allLabel={labels.allStatuses}
              options={[
                {
                  value: "verified",
                  label: labels.verified,
                  className: "bg-status-success text-status-success-foreground",
                },
                {
                  value: "unverified",
                  label: labels.unverified,
                  className: "bg-status-pending text-status-pending-foreground",
                },
              ]}
            />
            <CustomerLink href={createHref} className={primaryButtonClass}>
              <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
              {labels.create}
            </CustomerLink>
          </div>
        </header>
        <div className="overflow-x-auto">
          <DataTable
            className={tableClass}
            aria-busy={loading}
            data={customers}
            getRowId={(customer) => customer.id}
            columns={[
              tableColumn(
                "select",
                onDelete && (
                  <th scope="col" className="w-10 p-2">
                    <TableSelectionCheckbox
                      label={labels.selectAllRows}
                      checked={selection.all}
                      mixed={selection.mixed}
                      onChange={selection.toggleAll}
                      disabled={selectionDisabled || !selectable.length}
                    />
                  </th>
                ),
              ),
              tableColumn(
                "name",
                <TableSortHeader {...order} field="name" label={labels.customer} />,
              ),
              tableColumn(
                "email",
                <TableSortHeader {...order} field="email" label={labels.email} />,
              ),
              tableColumn(
                "status",
                <TableSortHeader {...order} field="status" label={labels.status} />,
              ),
              tableColumn(
                "sync",
                syncColumn &&
                  (syncColumn.sortValue ? (
                    <TableSortHeader {...order} field="sync" label={syncColumn.label} />
                  ) : (
                    <th scope="col" className={tableHeaderClass}>
                      {syncColumn.label}
                    </th>
                  )),
              ),
              tableColumn(
                "actions",
                <th scope="col" className={tableActionHeaderClass}>
                  <div className="flex items-center justify-end gap-2">
                    <span className="sr-only">{labels.actions}</span>
                    {onDelete && (
                      <TableBulkDelete
                        selection={selection}
                        getName={customerDisplayName}
                        onDelete={(customer) => onDelete!(customer.id)}
                        labels={labels}
                        disabled={selectionDisabled}
                      />
                    )}
                  </div>
                </th>,
              ),
            ]}
            caption={
              loading &&
              customers.length > 0 && (
                <caption className="sr-only">
                  <output>{labels.loading}</output>
                </caption>
              )
            }
            headerRowClassName={tableRowClass}
            bodyClassName="[&_tr:last-child]:border-0"
            afterRows={
              ((error && !loading) || customers.length === 0) && (
                <tr className={tableRowClass}>
                  <td
                    colSpan={(syncColumn ? 5 : 4) + (onDelete ? 1 : 0)}
                    className={cn(tableCellClass, "py-10 text-center text-muted-foreground")}
                  >
                    {error && !loading ? (
                      <p role="alert" className="text-destructive">
                        {error}
                      </p>
                    ) : (
                      <output>{loading ? labels.loading : labels.empty}</output>
                    )}
                  </td>
                </tr>
              )
            }
          >
            {(customer) => (
              <tr hidden={selection.isDeleting(customer.id)} className={tableRowClass}>
                {onDelete && (
                  <td className="w-10 p-2">
                    <TableSelectionCheckbox
                      label={`${labels.selectRow}: ${customerDisplayName(customer)}`}
                      checked={selection.isSelected(customer.id)}
                      mixed={false}
                      onChange={(checked) => selection.toggle(customer.id, checked)}
                      disabled={selectionDisabled}
                    />
                  </td>
                )}
                <td className={tableCellClass}>
                  <div className="flex items-center gap-3">
                    <CustomerAvatar customer={customer} />
                    <div className="space-y-0.5">
                      <CustomerLink
                        href={getCustomerHref(customer, "about")}
                        className="font-medium whitespace-nowrap hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {customerDisplayName(customer)}
                      </CustomerLink>
                      {customer.companyName?.trim() && (
                        <p className="text-xs text-muted-foreground">{customer.name}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td className={tableCellClass}>
                  <span className="whitespace-nowrap">{customer.email}</span>
                </td>
                <td className={tableCellClass}>
                  <CustomerStatusBadge
                    customer={customer}
                    labels={labels}
                    disabled={selectionDisabled}
                    onChange={
                      onSetVerified
                        ? (verified) =>
                            optimistic.run(
                              (rows) =>
                                rows.map((row) =>
                                  row.id === customer.id
                                    ? { ...row, emailVerified: verified }
                                    : row,
                                ),
                              () => onSetVerified(customer.id, verified),
                            )
                        : undefined
                    }
                  />
                </td>
                {syncColumn && <td className={tableCellClass}>{syncColumn.render(customer)}</td>}
                <td className={tableActionCellClass}>
                  <div className={tableActionsClass}>
                    {onImpersonate && (
                      <CustomerActionButton
                        disabled={selectionDisabled}
                        label={labels.impersonate}
                        labels={labels}
                        onAction={() => onImpersonate(customer.id)}
                      >
                        <UserRoundIcon aria-hidden="true" />
                      </CustomerActionButton>
                    )}
                    <IconTooltip label={labels.viewProjects}>
                      <CustomerLink
                        href={getCustomerHref(customer, "projects")}
                        className={iconButtonClass}
                        aria-label={labels.viewProjects}
                      >
                        <FolderKanbanIcon aria-hidden="true" />
                      </CustomerLink>
                    </IconTooltip>
                    <IconTooltip label={labels.edit}>
                      <CustomerLink
                        href={getCustomerHref(customer, "about")}
                        className={iconButtonClass}
                        aria-label={labels.edit}
                      >
                        <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                      </CustomerLink>
                    </IconTooltip>
                    {onDelete && (
                      <RecordDeleteButton
                        label={labels.deleteCustomer}
                        disabled={selectionDisabled}
                        onClick={(event) => deletion.open(customer.id, event.currentTarget)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            )}
          </DataTable>
        </div>
      </section>
      {deletion.dialog}
    </div>
  );
}

function CustomerDetailPageContent(
  props: CustomerDetailPageProps | CustomerDetailPageLoadingProps,
) {
  const {
    customer: suppliedCustomer,
    section = "about",
    sectionHrefs,
    labels: overrides,
    linkComponent: CustomerLink = Link,
  } = props;
  const ready = props.customer === null ? undefined : props;
  const onDelete = ready?.onDelete;
  const onSetVerified = ready?.onSetVerified;
  const labels = { ...customerLabels, ...overrides };
  const optimistic = useOptimisticAction(suppliedCustomer, suppliedCustomer?.id);
  const customer = optimistic.value;
  const backLink = (
    <BackLink linkComponent={CustomerLink} href={props.backHref}>
      {labels.back}
    </BackLink>
  );
  return (
    <>
      <header className={cn(cardClass, "flex flex-wrap items-center gap-4")}>
        {ready && customer ? (
          <>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-2 sm:w-auto sm:flex-1 sm:gap-x-4">
              <CustomerAvatar customer={customer} large />
              <div className="min-w-0 flex-1 basis-40">
                <PageBreadcrumb backLink={backLink}>
                  <h1 className="text-base font-semibold">{customerDisplayName(customer)}</h1>
                </PageBreadcrumb>
                <p className="truncate text-sm text-muted-foreground">{customer.email}</p>
              </div>
            </div>
            <dl className="ml-auto flex min-h-11 max-w-full flex-wrap justify-end gap-x-6 gap-y-2 self-start text-sm sm:min-h-6">
              <div>
                <dt className="sr-only">{labels.email}</dt>
                <dd className="mt-1">
                  <CustomerStatusBadge
                    customer={customer}
                    labels={labels}
                    disabled={optimistic.pending}
                    onChange={
                      onSetVerified
                        ? (verified) =>
                            optimistic.run(
                              (row) => row && { ...row, emailVerified: verified },
                              () => onSetVerified(customer.id, verified),
                            )
                        : undefined
                    }
                  />
                </dd>
              </div>
              {customer.banned && (
                <div>
                  <dt className="text-muted-foreground">{labels.banned}</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-status-canceled px-2 py-0.5 text-xs font-medium text-status-canceled-foreground before:size-1.5 before:shrink-0 before:rounded-full before:bg-current">
                    {labels.yes}
                  </dd>
                </div>
              )}
            </dl>
          </>
        ) : (
          <>
            <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-2 sm:w-auto sm:flex-1 sm:gap-x-4">
              <LoadingSkeleton className="size-16 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 basis-40 space-y-2">
                <PageBreadcrumb backLink={backLink}>
                  <LoadingSkeleton className="h-6 w-64 max-w-full" />
                </PageBreadcrumb>
                <LoadingSkeleton className="h-4 w-40 max-w-full" />
              </div>
            </div>
            <div className="ml-auto flex min-h-11 max-w-full items-center self-start sm:min-h-6 sm:items-start">
              <LoadingBadge label={labels.loading} />
            </div>
          </>
        )}
      </header>
      <nav aria-label={labels.sections} className="flex overflow-x-auto border-b border-border">
        {(["about", "projects", "accounting", "sync"] as const).map((tab: CustomerSection) => {
          const href = sectionHrefs[tab];
          if (!href) return null;
          return (
            <CustomerLink
              key={tab}
              href={href}
              aria-current={section === tab ? "page" : undefined}
              className={cn(
                "shrink-0 border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                section === tab && "border-primary text-primary",
              )}
            >
              {labels[tab]}
            </CustomerLink>
          );
        })}
      </nav>
      {section === "about" ? (
        ready && customer ? (
          <CustomerForm
            key={customer.id}
            customer={customer}
            labels={labels}
            onSubmit={(values) =>
              optimistic.run(
                (row) =>
                  row && {
                    ...row,
                    ...values,
                    emailVerified: row.email === values.email && row.emailVerified,
                  },
                () => ready.onSave(values),
              )
            }
            emailChangeDescription={ready.emailChangeDescription}
            disabled={optimistic.pending}
            onDelete={
              onDelete
                ? (id) =>
                    optimistic.run(
                      (row) => row,
                      () => onDelete(id),
                    )
                : undefined
            }
          />
        ) : (
          <CustomerForm
            customer={null}
            labels={labels}
            emailChangeDescription={props.emailChangeDescription}
          />
        )
      ) : ready ? (
        section === "projects" ? (
          ready.projectsContent
        ) : section === "accounting" ? (
          ready.accountingContent
        ) : (
          ready.syncContent
        )
      ) : null}
    </>
  );
}

export function CustomerNewPage({
  backHref,
  onCreate,

  className,
  labels: overrides,
  linkComponent: CustomerLink = Link,
}: CustomerNewPageProps) {
  const labels = { ...customerLabels, ...overrides };
  return (
    <div className={cn(pageClass, className)}>
      <CustomerForm
        labels={labels}
        onSubmit={onCreate}
        backLink={
          <BackLink linkComponent={CustomerLink} href={backHref}>
            {labels.back}
          </BackLink>
        }
      />
    </div>
  );
}

export function CustomersPage(props: CustomersPageProps) {
  return (
    <ActionToastProvider>
      <CustomersPageContent {...props} />
    </ActionToastProvider>
  );
}

export function CustomerDetailPage(
  props: CustomerDetailPageProps | CustomerDetailPageLoadingProps,
) {
  const { className } = props;
  useLoadingActivity(props.customer === null);
  return (
    <ActionToastProvider>
      <div className={cn(pageClass, className)}>
        <CustomerDetailPageContent key={props.customer?.id} {...props} />
      </div>
    </ActionToastProvider>
  );
}
