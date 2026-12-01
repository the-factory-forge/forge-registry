"use client";
import { Avatar } from "@base-ui/react/avatar";
import { ShieldCheckIcon, ShieldOffIcon } from "lucide-react";
import { useState } from "react";

import { ActionToastProvider } from "@/components/action-toast";
import { Button } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { useLoadingActivity } from "@/components/loading-indicator";
import {
  EmployeeTableActionCells,
  type EmployeeActionCallbacks,
} from "@/components/plugins/employees/employee-actions";
import { EmployeeCreateDialog } from "@/components/plugins/employees/employee-create-dialog";
import { EmployeeDeleteDialog } from "@/components/plugins/employees/employee-delete-dialog";
import {
  EMPLOYEE_SORT_FIELDS,
  type EmployeeStatus,
  employeeDefaultSort,
  sortEmployees,
  type EmployeeSort,
} from "@/components/plugins/employees/schema";
import { TableSortHeader, useTableSort, type TableSortProps } from "@/components/table-sort";
export { EmployeeDeleteDialog } from "@/components/plugins/employees/employee-delete-dialog";
export type {
  EmployeeDeletionAdapter,
  EmployeeDeletionGroup,
  EmployeeDeletionPreview,
  EmployeeDeletionDecisions,
  EmployeeDeleteDialogProps,
} from "@/components/plugins/employees/employee-delete-dialog";
import { employeeLabels, type EmployeeLabels } from "@/components/plugins/employees/labels";
import {
  EMPLOYEE_PAGE_SIZE,
  isEmployeeAdmin,
  type CreateEmployee,
  type InvitationResult,
  type Employee,
} from "@/components/plugins/employees/schema";
import { statusBadgeClass } from "@/components/status-toggle";
import { TablePagination } from "@/components/table-pagination";
import { matchesTableSearch, TableSearch } from "@/components/table-search";
import {
  TableBulkDelete,
  TableSelectionCheckbox,
  useTableSelection,
} from "@/components/table-selection";
import {
  TableStatusFilter,
  useTableStatusFilter,
  type TableStatusFilterProps,
} from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import {
  tableActionHeaderClass,
  tableCellClass,
  tableClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { retainRemovedItems, useOptimisticAction } from "@/components/utils/use-optimistic-action";
export { EmployeeCreateDialog } from "@/components/plugins/employees/employee-create-dialog";
export { EmployeePhotoField } from "@/components/plugins/employees/employee-photo-field";
export type { EmployeePhotoFieldProps } from "@/components/plugins/employees/employee-photo-field";
export type {
  Employee,
  CreateEmployee,
  UpdateEmployee,
  VerificationResult,
  InvitationResult,
} from "@/components/plugins/employees/schema";
export type { EmployeeLabels } from "@/components/plugins/employees/labels";
export interface EmployeesPageProps
  extends
    EmployeeActionCallbacks,
    TableSortProps<EmployeeSort["field"]>,
    TableStatusFilterProps<EmployeeStatus> {
  employees: readonly Employee[];
  /** For server pagination, filter the full directory before supplying this page. */
  search?: string;
  onSearchChange?: (search: string) => void;
  currentUserId: string;
  /** Role from the host's authenticated session. Missing or non-admin roles render nothing. */
  currentUserRole: string | null | undefined;
  total: number;
  offset: number;
  onOffsetChange: (offset: number) => void;
  onCreate: (values: CreateEmployee) => Promise<InvitationResult>;
  loading?: boolean;
  error?: boolean;
  labels?: Partial<EmployeeLabels>;
  className?: string;
}
function EmployeesPageContent({
  employees: suppliedEmployees,
  search: controlledSearch,
  onSearchChange,
  currentUserId,
  currentUserRole,
  total,
  offset,
  onOffsetChange,
  onCreate,
  loading = false,
  error = false,
  onUpdate,
  onSetWebsitePublished,
  onDelete,
  deletion,
  onUploadPhoto,
  photoOptions,
  onSendVerification,
  labels: overrides,
  className,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  ...sortProps
}: EmployeesPageProps) {
  const statusFilter = useTableStatusFilter({
    statusFilter: controlledStatus,
    onStatusFilterChange,
  });
  const { status } = statusFilter;
  useLoadingActivity(loading);
  const [localSearch, setLocalSearch] = useState("");
  const search = controlledSearch ?? localSearch;
  const complete = total <= suppliedEmployees.length;
  const order = useTableSort<EmployeeSort["field"]>(
    sortProps,
    employeeDefaultSort,
    undefined,
    complete || sortProps.onSortChange
      ? {
          owner: "employees",
          key: "directory",
          legacyKey: "employees",
          fields: EMPLOYEE_SORT_FIELDS,
        }
      : undefined,
  );
  const scope = JSON.stringify([
    currentUserId,
    currentUserRole,
    offset,
    search,
    status,
    order.value,
  ]);
  const optimistic = useOptimisticAction(suppliedEmployees, scope);
  const employees = optimistic.value;
  const labels = { ...employeeLabels, ...overrides };
  // ponytail: fallback searches supplied rows; use onSearchChange for server pagination.
  const searchedEmployees = onSearchChange
    ? employees
    : employees.filter((employee) =>
        matchesTableSearch(
          search,
          employee.name,
          employee.email,
          isEmployeeAdmin(employee.role) ? labels.roleAdmin : labels.roleUser,
          employee.banned ? labels.disabled : labels.active,
          employee.emailVerified ? labels.verified : labels.unverified,
        ),
      );
  const filteredEmployees = status
    ? searchedEmployees.filter((employee) => Boolean(employee.banned) === (status === "disabled"))
    : searchedEmployees;
  const visibleTotal =
    complete && status
      ? filteredEmployees.length
      : Math.max(0, total + employees.length - suppliedEmployees.length);
  const orderedEmployees =
    complete && !sortProps.onSortChange
      ? sortEmployees(filteredEmployees, order.value)
      : filteredEmployees;
  const selectable = isEmployeeAdmin(currentUserRole)
    ? filteredEmployees.filter(
        (employee) => employee.id !== currentUserId && !employee.id.startsWith("pending-"),
      )
    : [];
  const selection = useTableSelection(selectable, scope);
  const selectionDisabled = loading || error || optimistic.pending || selection.pending;
  if (!isEmployeeAdmin(currentUserRole)) return null;
  return (
    <section
      className={cn(tablePanelClass, "mx-auto w-full max-w-7xl px-0", className)}
      aria-label={labels.title}
    >
      <header className="flex flex-wrap items-center justify-between gap-4 px-6 pb-6">
        <h1 className="font-sans text-base font-semibold">{labels.title}</h1>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          <TableSearch
            value={search}
            label={labels.search}
            clearLabel={labels.clearSearch}
            onValueChange={(value) => {
              setLocalSearch(value);
              if (onSearchChange && offset) onOffsetChange(0);
              onSearchChange?.(value);
            }}
          />
          <TableStatusFilter
            {...statusFilter}
            label={labels.filterByStatus}
            allLabel={labels.allStatuses}
            options={[
              {
                value: "active",
                label: labels.active,
                className: "bg-status-success text-status-success-foreground",
              },
              {
                value: "disabled",
                label: labels.disabled,
                className: "bg-status-canceled text-status-canceled-foreground",
              },
            ]}
          />
          <EmployeeCreateDialog
            currentUserRole={currentUserRole}
            disabled={selectionDisabled}
            onCreate={(values) => {
              const employee: Employee = {
                id: `pending-${crypto.randomUUID()}`,
                name: values.name,
                email: values.email,
                role: values.role,
                emailVerified: false,
              };
              return optimistic.run(
                (rows) => [employee, ...rows],
                () => onCreate(values),
              );
            }}
            labels={labels}
          />
        </div>
      </header>
      <div className="px-6">
        <div className="min-w-0 overflow-x-auto">
          <DataTable
            className={tableClass}
            aria-busy={loading}
            data={retainRemovedItems(orderedEmployees, suppliedEmployees, optimistic.pending)}
            getRowId={(employee) => employee.id}
            columns={[
              tableColumn(
                "select",
                <th scope="col" className="w-10 p-2">
                  <TableSelectionCheckbox
                    label={labels.selectAllRows}
                    checked={selection.all}
                    mixed={selection.mixed}
                    onChange={selection.toggleAll}
                    disabled={selectionDisabled || !selectable.length}
                  />
                </th>,
              ),
              ...EMPLOYEE_SORT_FIELDS.map((field) =>
                tableColumn(
                  field,
                  <TableSortHeader
                    {...order}
                    onValueChange={
                      complete || sortProps.onSortChange ? order.onValueChange : undefined
                    }
                    field={field}
                    label={labels[field]}
                  />,
                ),
              ),
              tableColumn(
                "actions",
                <th scope="col" className={tableActionHeaderClass}>
                  <div className="flex items-center justify-end gap-2">
                    <span className="sr-only">{labels.actions}</span>
                    {deletion ? (
                      <EmployeeDeleteDialog
                        bulk
                        employees={selection.selected}
                        adapter={deletion}
                        labels={labels}
                        disabled={selectionDisabled}
                      />
                    ) : (
                      <TableBulkDelete
                        selection={selection}
                        getName={(employee) => employee.name}
                        onDelete={(employee) => onDelete(employee.id)}
                        labels={labels}
                        disabled={selectionDisabled}
                        description={labels.deleteDescription.replace(
                          "{name}",
                          selection.selected.map((row) => row.name).join(", "),
                        )}
                      />
                    )}
                  </div>
                </th>,
              ),
            ]}
            caption={
              loading &&
              filteredEmployees.length > 0 && (
                <caption className="sr-only">
                  <output>{labels.loading}</output>
                </caption>
              )
            }
            headClassName="[&_tr]:border-b"
            headerRowClassName={tableRowClass}
            bodyClassName="[&_tr:last-child]:border-0"
            afterRows={
              ((error && !loading) || filteredEmployees.length === 0) && (
                <tr>
                  <td colSpan={7} className={cn(tableCellClass, "py-8")}>
                    {error && !loading ? (
                      <p role="alert" className="text-destructive">
                        {labels.error}
                      </p>
                    ) : (
                      <output className="text-muted-foreground">
                        {loading
                          ? labels.loading
                          : search.trim() || status
                            ? labels.noMatches
                            : labels.empty}
                      </output>
                    )}
                  </td>
                </tr>
              )
            }
          >
            {(employee) => (
              <tr
                hidden={
                  selection.isDeleting(employee.id) ||
                  !filteredEmployees.some((row) => row.id === employee.id)
                }
                className={tableRowClass}
              >
                <td className="w-10 p-2">
                  <TableSelectionCheckbox
                    label={`${labels.selectRow}: ${employee.name}`}
                    checked={selection.isSelected(employee.id)}
                    mixed={false}
                    onChange={(checked) => selection.toggle(employee.id, checked)}
                    disabled={
                      selectionDisabled ||
                      !(employee.id !== currentUserId && !employee.id.startsWith("pending-"))
                    }
                  />
                </td>
                <td aria-label={employee.name} className={cn(tableCellClass, "whitespace-nowrap")}>
                  <div className="flex items-center gap-3">
                    <Avatar.Root className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border">
                      <Avatar.Image
                        className="size-full object-cover"
                        src={employee.image ?? undefined}
                        alt=""
                      />
                      <Avatar.Fallback>
                        {employee.name
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part.charAt(0))
                          .join("")
                          .toUpperCase()}
                      </Avatar.Fallback>
                    </Avatar.Root>
                    <span className="max-w-48 truncate font-medium" title={employee.name}>
                      {employee.name}
                    </span>
                  </div>
                </td>
                <td className={cn(tableCellClass, "whitespace-nowrap")} aria-label={employee.email}>
                  <div className="flex items-center gap-3">
                    <IconTooltip
                      label={employee.emailVerified ? labels.verified : labels.unverified}
                    >
                      <Button
                        variant="plain"
                        aria-label={employee.emailVerified ? labels.verified : labels.unverified}
                        className={cn(
                          "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-8",
                          employee.emailVerified
                            ? "bg-status-success text-status-success-foreground"
                            : "bg-status-pending text-status-pending-foreground",
                        )}
                      >
                        {employee.emailVerified ? (
                          <ShieldCheckIcon className="size-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <ShieldOffIcon className="size-4 shrink-0" aria-hidden="true" />
                        )}
                      </Button>
                    </IconTooltip>
                    <span className="max-w-72 truncate" title={employee.email}>
                      {employee.email}
                    </span>
                  </div>
                </td>
                <td className={cn(tableCellClass, "whitespace-nowrap")}>
                  {isEmployeeAdmin(employee.role) ? labels.roleAdmin : labels.roleUser}
                </td>
                <td className={cn(tableCellClass, "whitespace-nowrap")}>
                  <span
                    className={cn(
                      statusBadgeClass,
                      "before:size-1.5 before:shrink-0 before:rounded-full before:bg-current",
                      employee.banned
                        ? "bg-status-canceled text-status-canceled-foreground"
                        : "bg-status-success text-status-success-foreground",
                    )}
                  >
                    {employee.banned ? labels.disabled : labels.active}
                  </span>
                </td>
                <EmployeeTableActionCells
                  key={scope}
                  deletion={deletion}
                  onUploadPhoto={onUploadPhoto}
                  photoOptions={photoOptions}
                  employee={employee}
                  disabled={selectionDisabled || employee.id.startsWith("pending-")}
                  currentUserId={currentUserId}
                  labels={labels}
                  onSetWebsitePublished={
                    onSetWebsitePublished
                      ? (id, published) =>
                          optimistic.run(
                            (rows) =>
                              rows.map((row) =>
                                row.id === id ? { ...row, websitePublished: published } : row,
                              ),
                            () => onSetWebsitePublished(id, published),
                          )
                      : undefined
                  }
                  onUpdate={(values) =>
                    optimistic.run(
                      (rows) =>
                        rows.map((row) =>
                          row.id === values.id
                            ? {
                                ...row,
                                ...values,
                                emailVerified: row.email === values.email && row.emailVerified,
                              }
                            : row,
                        ),
                      () => onUpdate(values),
                    )
                  }
                  onDelete={(id) =>
                    optimistic.run(
                      (rows) => rows.filter((row) => row.id !== id),
                      () => onDelete(id),
                    )
                  }
                  onSendVerification={onSendVerification}
                />
              </tr>
            )}
          </DataTable>
        </div>
        <TablePagination
          disabled={selectionDisabled}
          summary={`${visibleTotal} ${labels.total}`}
          page={Math.floor(offset / EMPLOYEE_PAGE_SIZE) + 1}
          pageCount={Math.max(1, Math.ceil(total / EMPLOYEE_PAGE_SIZE))}
          label={labels.title}
          previousLabel={labels.previous}
          nextLabel={labels.next}
          previousDisabled={offset <= 0}
          nextDisabled={offset + EMPLOYEE_PAGE_SIZE >= total}
          onPrevious={() => onOffsetChange(Math.max(0, offset - EMPLOYEE_PAGE_SIZE))}
          onNext={() => onOffsetChange(offset + EMPLOYEE_PAGE_SIZE)}
        />
      </div>
    </section>
  );
}

export function EmployeesPage(props: EmployeesPageProps) {
  return (
    <ActionToastProvider>
      <EmployeesPageContent {...props} />
    </ActionToastProvider>
  );
}
