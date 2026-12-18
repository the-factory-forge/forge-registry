"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Toast } from "@base-ui/react/toast";
import { EyeIcon, PlusIcon, RefreshCwIcon, RefreshCwOffIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link, type LinkProps } from "@/components/link";
import {
  LoadingBadge,
  LoadingSkeleton,
  useLoadingActivity,
  LoadingTableRows,
} from "@/components/loading-indicator";
import { SupportComposer } from "@/components/plugins/supports/composer";
import {
  supportTypeShortLabels,
  supportsLabels,
  type SupportsLabels,
} from "@/components/plugins/supports/labels";
import {
  SUPPORT_DEFAULT_SORT,
  SUPPORT_SORT_FIELDS,
  SUPPORT_PAGE_SIZE,
  supportSortSchema,
  type SupportColumnSort,
} from "@/components/plugins/supports/schema";
import type {
  SupportActivity,
  SupportSort,
  SupportStatus,
  SupportTicket,
  SupportsClient,
} from "@/components/plugins/supports/types";
import {
  SupportAttachments,
  SupportMarkdown,
  SupportPrioritySelect,
  SupportStatusBadge,
  SupportStatusFilter,
  SupportTypeBadge,
  buttonClass,
  inputClass,
  isSelectablePriority,
  primaryClass,
  supportError,
} from "@/components/plugins/supports/ui";
import { ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { TableSearch } from "@/components/table-search";
import { TableSortHeader, useTableSort, type TableSortProps } from "@/components/table-sort";
import { cn } from "@/components/utils/cn";
import {
  tablePanelClass,
  tableClass,
  tableRowClass,
  tableHeaderClass,
  tableCellClass,
  tableActionCellClass,
  tableActionHeaderClass,
  tableActionsClass,
} from "@/components/utils/table-styles";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

export type * from "./types";
export type { SupportsLabels } from "./labels";
export { supportsLabels } from "./labels";
export { SUPPORT_DEFAULT_SORT, SUPPORT_SORT_FIELDS } from "./schema";
interface Appearance {
  className?: string;
  labels?: Partial<SupportsLabels>;
  linkComponent?: ComponentType<LinkProps>;
  formatDate?: (iso: string) => string;
}
const formatDateDefault = (iso: string) =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(new Date(iso));
export interface SupportCreateDialogProps extends Appearance {
  client: SupportsClient;
  onCreated?: (ticket: SupportTicket) => void;
  disabled?: boolean;
  /** An external trigger controls the panel instead of the built-in button. */
  panel?: { open: boolean; onOpenChange: (open: boolean) => void };
}
export function SupportCreateDialog({
  client,
  onCreated,
  disabled,
  panel,
  labels: overrides,
  className,
}: SupportCreateDialogProps) {
  const labels = { ...supportsLabels, ...overrides };
  const [localOpen, setLocalOpen] = useState(false);
  const open = panel?.open ?? localOpen;
  const setOpen = panel?.onOpenChange ?? setLocalOpen;
  const [pending, setPending] = useState(false);
  return (
    <ActionToastProvider closeLabel={labels.close}>
      <Dialog.Root
        modal={false}
        disablePointerDismissal
        open={open}
        onOpenChange={(value) => {
          if (!pending) setOpen(value);
        }}
      >
        {!panel && (
          <Dialog.Trigger disabled={disabled} className={cn(primaryClass, className)}>
            <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
            {labels.add}
          </Dialog.Trigger>
        )}
        <Dialog.Portal>
          <Dialog.Popup
            data-html2canvas-ignore=""
            className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-lg flex-col border-l border-border bg-background text-foreground shadow-xl data-ending-style:translate-x-full data-starting-style:translate-x-full motion-safe:transition-transform motion-safe:duration-200"
          >
            <div className="shrink-0 space-y-2 border-b border-border px-4 py-4 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <Dialog.Title className="text-lg font-semibold">{labels.createTitle}</Dialog.Title>
                <DialogCloseButton label={labels.close} disabled={pending} />
              </div>
              <Dialog.Description className="text-sm text-muted-foreground">
                {labels.instructions}
              </Dialog.Description>
            </div>
            <SupportComposer
              client={client}
              labels={labels}
              onPendingChange={setPending}
              onCancel={() => setOpen(false)}
              onCreated={(ticket) => {
                setPending(false);
                setOpen(false);
                onCreated?.(ticket);
              }}
            />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </ActionToastProvider>
  );
}
export interface SupportsPageProps extends Appearance {
  client: SupportsClient;
  renderStatus?: (ticketId: string) => ReactNode;
  tickets: readonly SupportTicket[];
  total: number;
  search: string;
  status?: SupportStatus;
  onStatusChange?: (status: SupportStatus | undefined) => void;
  page: number;
  sort?: SupportSort;
  onSortChange?: TableSortProps<SupportColumnSort["field"]>["onSortChange"];
  sortStorageKey?: string;
  onSearchChange: (search: string) => void;
  onPageChange: (page: number) => void;
  getTicketHref: (ticket: SupportTicket) => string;
  onChanged?: () => void;
  /** Open the same creation panel as the host's sidebar shortcut. */
  onCreate?: () => void;
  onCreated?: (ticket: SupportTicket) => void;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onRefresh?: () => void;
}
function QueueRefreshButton({
  label,
  loading,
  onRefresh,
}: {
  label: string;
  loading?: boolean;
  onRefresh: () => void;
}) {
  const [manualRefresh, setManualRefresh] = useState(false);
  return (
    <IconButton
      label={label}
      disabled={loading}
      aria-busy={loading}
      className={cn(
        "disabled:opacity-100",
        (loading || manualRefresh) &&
          "border-current! bg-status-pending! text-status-pending-foreground!",
      )}
      onClick={() => {
        setManualRefresh(true);
        onRefresh();
      }}
    >
      <RefreshCwIcon
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0",
          loading
            ? "motion-safe:animate-[spin_600ms_linear_infinite]"
            : manualRefresh && "animate-[spin_600ms_linear] motion-reduce:[animation-duration:0s]",
        )}
        onAnimationEnd={() => setManualRefresh(false)}
      />
    </IconButton>
  );
}

function SupportsContent({
  client,
  renderStatus,
  tickets,
  total,
  search,
  status,
  onStatusChange,
  page,
  sort,
  onSortChange,
  sortStorageKey,
  onSearchChange,
  onPageChange,
  getTicketHref,
  onChanged,
  onCreate,
  onCreated,
  loading,
  error,
  onRetry,
  onRefresh,
  labels: overrides,
  linkComponent: TicketLink = Link,
  formatDate = formatDateDefault,
  className,
}: SupportsPageProps) {
  const labels = { ...supportsLabels, ...overrides };
  const toast = useActionToast();
  const order = useTableSort<SupportColumnSort["field"]>(
    {
      sort: supportSortSchema.safeParse(sort).data,
      onSortChange,
      sortStorageKey,
      sortLabels: labels,
    },
    SUPPORT_DEFAULT_SORT,
    undefined,
    onSortChange
      ? { owner: "supports", key: "queue", legacyKey: "supports", fields: SUPPORT_SORT_FIELDS }
      : undefined,
  );
  const activeSort = order.value ?? SUPPORT_DEFAULT_SORT;
  const { field, direction } = activeSort;
  const scope = useMemo(
    () => ({ client, search, status, page, field, direction }),
    [client, search, status, page, field, direction],
  );
  const cancellation = useOptimisticAction(tickets, scope);
  const retry = onRetry ?? onRefresh;
  const refreshedOnEntry = useRef(false);
  useEffect(() => {
    if (refreshedOnEntry.current || loading || error || !onRefresh || !tickets.length) return;
    refreshedOnEntry.current = true;
    onRefresh();
  }, [loading, error, onRefresh, tickets.length]);
  useLoadingActivity(Boolean(loading));
  return (
    <section className={cn("min-w-0 text-foreground", className)}>
      <div className={cn(tablePanelClass, "space-y-5")}>
        <header className="flex flex-wrap items-center gap-x-2 gap-y-4">
          <div className="flex min-w-0 flex-1 basis-64 items-center justify-between gap-4">
            <h1 className="font-sans text-base font-semibold wrap-anywhere">{labels.title}</h1>
            {loading &&
              (onRefresh ? (
                <output className="sr-only">{labels.loading}</output>
              ) : (
                <LoadingBadge label={labels.loading} />
              ))}
            <TableSearch
              className="min-w-10 shrink md:min-w-8"
              value={search}
              onValueChange={onSearchChange}
              label={labels.search}
              clearLabel={labels.clearSearch}
              maxLength={250}
            />
          </div>
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            {error && !loading ? (
              retry ? (
                <>
                  <span role="alert" className="sr-only">
                    {labels.loadError}
                  </span>
                  <Button
                    className="border-current bg-status-canceled text-status-canceled-foreground hover:bg-status-canceled/80 hover:text-status-canceled-foreground"
                    aria-label={`${labels.refreshError} – ${labels.retry}`}
                    onClick={retry}
                  >
                    <RefreshCwOffIcon aria-hidden="true" className="size-4 shrink-0" />
                    {labels.refreshError}
                  </Button>
                </>
              ) : (
                <ErrorBadge>{labels.loadError}</ErrorBadge>
              )
            ) : (
              onRefresh && (
                <QueueRefreshButton
                  label={labels.refresh}
                  loading={loading}
                  onRefresh={onRefresh}
                />
              )
            )}
            {onStatusChange && (
              <SupportStatusFilter status={status} onChange={onStatusChange} labels={labels} />
            )}
            {onCreate ? (
              <Button variant="primary" className={primaryClass} onClick={onCreate}>
                <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                {labels.add}
              </Button>
            ) : (
              <SupportCreateDialog client={client} labels={labels} onCreated={onCreated} />
            )}
          </div>
        </header>
        <div className="overflow-x-auto">
          <DataTable
            className={tableClass}
            aria-busy={loading}
            data={cancellation.value}
            getRowId={(ticket) => ticket.id}
            columns={[
              ...(
                [
                  ["title", labels.ticketTitle],
                  ["status", labels.status],
                  ["priority", labels.priority],
                  ["author", labels.author],
                  ["updatedAt", labels.updated],
                ] as const
              ).map(([column, label]) => {
                if (column === "priority") {
                  return tableColumn(
                    column,
                    client.setPriority ? (
                      <th scope="col" className={tableHeaderClass}>
                        {label}
                      </th>
                    ) : null,
                  );
                }

                return tableColumn(
                  column,
                  <TableSortHeader
                    field={column}
                    label={label}
                    {...order}
                    onValueChange={onSortChange ? order.onValueChange : undefined}
                  />,
                );
              }),
              tableColumn(
                "actions",
                <th scope="col" className={tableActionHeaderClass}>
                  <span className="sr-only">{labels.actions}</span>
                </th>,
              ),
            ]}
            beforeRows={
              <>
                {cancellation.error && (
                  <tr>
                    <td colSpan={client.setPriority ? 6 : 5} className="p-4">
                      <ErrorBadge>
                        {supportError(cancellation.error, {
                          ...labels,
                          saveError: labels.cancelError,
                        })}
                      </ErrorBadge>
                    </td>
                  </tr>
                )}
                {loading && !tickets.length ? (
                  <LoadingTableRows columns={client.setPriority ? 6 : 5} />
                ) : (
                  !tickets.length &&
                  !error && (
                    <tr>
                      <td
                        colSpan={client.setPriority ? 6 : 5}
                        className="p-8 text-center text-muted-foreground"
                      >
                        <output>{labels.empty}</output>
                      </td>
                    </tr>
                  )
                )}
              </>
            }
          >
            {(ticket) => (
              <tr className={tableRowClass}>
                <td className={tableCellClass}>
                  <TicketLink
                    href={getTicketHref(ticket)}
                    className="inline-block min-h-10 max-w-72 content-center truncate rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring md:min-h-8"
                  >
                    <span className="text-muted-foreground">
                      {overrides?.[ticket.type] ?? supportTypeShortLabels[ticket.type]}:
                    </span>{" "}
                    {ticket.title}
                  </TicketLink>
                </td>
                <td className={tableCellClass}>
                  {renderStatus?.(ticket.id) ?? (
                    <SupportStatusBadge status={ticket.status} labels={labels} />
                  )}
                </td>
                {client.setPriority && (
                  <td className={cn(tableCellClass, "whitespace-nowrap")}>
                    {isSelectablePriority(ticket.priority) ? (
                      labels[ticket.priority]
                    ) : (
                      <span className="text-muted-foreground">{labels.noPriority}</span>
                    )}
                  </td>
                )}
                <td className={tableCellClass}>{ticket.author.name}</td>
                <td className={cn(tableCellClass, "whitespace-nowrap tabular-nums")}>
                  <time dateTime={ticket.updatedAt}>{formatDate(ticket.updatedAt)}</time>
                </td>
                <td className={tableActionCellClass} aria-label={labels.actions}>
                  <div className={tableActionsClass}>
                    <IconTooltip label={labels.view}>
                      <TicketLink
                        href={getTicketHref(ticket)}
                        aria-label={`${labels.view}: ${ticket.title}`}
                        className={cn(buttonClass, "size-10 p-0 md:size-8")}
                      >
                        <EyeIcon className="size-4 shrink-0" aria-hidden="true" />
                      </TicketLink>
                    </IconTooltip>
                    <IconTooltip label={labels.cancelTicket}>
                      <Button
                        aria-label={`${labels.cancelTicket}: ${ticket.title}`}
                        className="size-10 p-0 enabled:text-destructive md:size-8"
                        disabled={
                          ticket.status !== "open" || loading || error || cancellation.pending
                        }
                        onClick={() => {
                          void cancellation
                            .run(
                              (current) =>
                                current.map((entry) =>
                                  entry.id === ticket.id ? { ...entry, status: "canceled" } : entry,
                                ),
                              () => client.setStatus(ticket.id, "canceled"),
                              () => {
                                toast(labels.statusSaved);
                                onChanged?.();
                              },
                            )
                            .catch(() => {});
                        }}
                      >
                        <XIcon className="size-4 shrink-0" aria-hidden="true" />
                      </Button>
                    </IconTooltip>
                  </div>
                </td>
              </tr>
            )}
          </DataTable>
        </div>
        <TablePagination
          summary={labels.total(total)}
          page={page}
          pageCount={Math.max(1, Math.ceil(total / SUPPORT_PAGE_SIZE))}
          previousDisabled={page <= 1}
          nextDisabled={page * SUPPORT_PAGE_SIZE >= total}
          disabled={loading}
          onPrevious={() => onPageChange(page - 1)}
          onNext={() => onPageChange(page + 1)}
          label={labels.pagination}
          previousLabel={labels.previous}
          nextLabel={labels.next}
        />
      </div>
    </section>
  );
}
export function SupportsPage(props: SupportsPageProps) {
  return (
    <ActionToastProvider closeLabel={props.labels?.close}>
      <SupportsContent {...props} />
    </ActionToastProvider>
  );
}
export interface SupportDetailPageProps extends Appearance {
  integrationContent?: ReactNode;
  attachmentNote?: string;
  statusBadge?: ReactNode;
  client: SupportsClient;
  ticket: SupportTicket;
  activity: readonly SupportActivity[];
  backHref: string;
  onChanged: () => void;
  onLoadMore?: () => void;
  loading?: boolean;
  error?: boolean;
}
export type SupportDetailPageLoadingProps = Pick<
  SupportDetailPageProps,
  "backHref" | "className" | "labels" | "linkComponent"
> & { ticket: null };

function DetailContent({
  backLink,
  integrationContent,
  attachmentNote,
  statusBadge,
  client,
  ticket,
  activity,
  onChanged,
  onLoadMore,
  loading,
  error,
  labels: overrides,
  formatDate = formatDateDefault,
}: SupportDetailPageProps & { backLink: ReactNode }) {
  const labels = { ...supportsLabels, ...overrides };
  const toast = useActionToast();
  const scope = useMemo(() => ({ client, id: ticket.id }), [client, ticket.id]);
  const status = useOptimisticAction(ticket.status, scope);
  const notifications = Toast.useToastManager();
  const priority = useOptimisticAction(ticket.priority ?? null, scope);
  const [closeScope, setCloseScope] = useState<typeof scope | null>(null);
  const statusButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirming = closeScope === scope;
  function changeStatus(next: "open" | "closed") {
    void status
      .run(
        () => next,
        () => client.setStatus(ticket.id, next),
        () => {
          setCloseScope(null);
          toast(labels.statusSaved);
          onChanged();
        },
      )
      .catch(() => {});
  }
  useLoadingActivity(Boolean(loading));
  return (
    <>
      <SupportComposer
        key={ticket.id}
        client={client}
        ticketId={ticket.id}
        labels={labels}
        onChanged={onChanged}
        actions={
          <Button
            ref={statusButton}
            variant={status.value === "open" ? "destructive" : "outline"}
            disabled={loading || status.pending}
            onClick={() => {
              if (status.value === "open") setCloseScope(scope);
              else changeStatus("open");
            }}
          >
            {status.value === "open" ? labels.closeTicket : labels.reopen}
          </Button>
        }
      >
        <header className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <PageBreadcrumb backLink={backLink}>
              <h1 className="min-w-0 text-2xl font-semibold break-words">{ticket.title}</h1>
            </PageBreadcrumb>
            {statusBadge ?? <SupportStatusBadge status={status.value} labels={labels} />}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <SupportTypeBadge type={ticket.type} labels={labels} />
            <span>{ticket.author.name}</span>
            <time dateTime={ticket.createdAt}>{formatDate(ticket.createdAt)}</time>
          </div>
          {client.setPriority && (
            <div className="w-fit max-w-full">
              <SupportPrioritySelect
                value={priority.value}
                disabled={priority.pending}
                labels={labels}
                onChange={(next) => {
                  void priority
                    .run(
                      () => next,
                      () => client.setPriority!(ticket.id, next).finally(onChanged),
                      () => toast(labels.prioritySaved),
                    )
                    .catch(() => {
                      if (priority.isCurrent())
                        notifications.add({ title: labels.priorityError, type: "error" });
                    });
                }}
              />
            </div>
          )}
        </header>
        {integrationContent}
        {status.error && !confirming && (
          <ErrorBadge>{supportError(status.error, labels)}</ErrorBadge>
        )}
        {error && (
          <div className="flex flex-wrap items-center gap-2">
            <ErrorBadge>{labels.loadError}</ErrorBadge>
            <Button onClick={onChanged}>{labels.retry}</Button>
          </div>
        )}
        <SupportMarkdown value={ticket.description} />
        <SupportAttachments
          files={ticket.attachments}
          client={client}
          labels={labels}
          note={attachmentNote}
        />
        <section className="space-y-5 border-t border-border pt-5" aria-label={labels.discussion}>
          <h2 className="text-lg font-semibold">{labels.discussion}</h2>
          {!activity.length && <p className="text-sm text-muted-foreground">{labels.noActivity}</p>}
          <ol className="space-y-5">
            {activity.map((entry) => (
              <li key={entry.id} className="min-w-0 space-y-3 border-b border-border pb-5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="font-medium">{entry.author.name}</span>
                  {entry.kind === "status" && (
                    <span>
                      {entry.status === "canceled"
                        ? labels.canceledActivity
                        : entry.status === "closed"
                          ? labels.closedActivity
                          : labels.reopenedActivity}
                    </span>
                  )}
                  <time
                    className="ml-auto text-xs text-muted-foreground"
                    dateTime={entry.createdAt}
                  >
                    {formatDate(entry.createdAt)}
                  </time>
                </div>
                {entry.body && <SupportMarkdown value={entry.body} />}
                <SupportAttachments
                  files={entry.attachments}
                  client={client}
                  labels={labels}
                  note={attachmentNote}
                />
              </li>
            ))}
          </ol>
          {onLoadMore && (
            <Button disabled={loading} onClick={onLoadMore}>
              {labels.loadMore}
            </Button>
          )}
        </section>
      </SupportComposer>
      <Dialog.Root
        open={confirming}
        onOpenChange={(open) => {
          if (!open && !status.pending) setCloseScope(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
          <Dialog.Popup
            initialFocus={cancelButton}
            finalFocus={statusButton}
            className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 scroll-py-32 space-y-5 overflow-y-auto rounded-xl border border-border bg-card px-6 text-card-foreground shadow-xl"
          >
            <div
              data-dialog-header
              className="sticky top-0 z-20 -mx-6 mb-0 flex items-start justify-between gap-3 bg-card px-6 pt-5 pb-2 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
            >
              <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
                {labels.closeTitle}
              </Dialog.Title>
              <DialogCloseButton label={labels.close} disabled={status.pending} />
            </div>
            <Dialog.Description className="text-sm text-muted-foreground">
              {labels.closeDescription}
            </Dialog.Description>
            <div className="min-h-5 text-sm text-destructive">
              {status.error && <ErrorBadge>{supportError(status.error, labels)}</ErrorBadge>}
            </div>
            <div
              data-dialog-footer
              className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-card px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
            >
              <Dialog.Close ref={cancelButton} className={buttonClass} disabled={status.pending}>
                {labels.cancel}
              </Dialog.Close>
              <Button
                variant="destructive"
                disabled={loading || status.pending || status.value !== "open"}
                aria-busy={status.pending}
                onClick={() => changeStatus("closed")}
              >
                {status.pending ? labels.saving : labels.closeTicket}
              </Button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
export function SupportDetailPage(props: SupportDetailPageProps | SupportDetailPageLoadingProps) {
  const labels = { ...supportsLabels, ...props.labels };
  useLoadingActivity(props.ticket === null);
  const backLink = (
    <BreadcrumbLink linkComponent={props.linkComponent ?? Link} href={props.backHref}>
      {labels.back}
    </BreadcrumbLink>
  );
  return (
    <ActionToastProvider closeLabel={props.labels?.close}>
      <article
        className={cn("mx-auto max-w-4xl min-w-0 space-y-6 text-foreground", props.className)}
      >
        {props.ticket === null ? (
          <>
            <header className="space-y-3">
              <div className="flex min-h-8 items-start justify-between gap-3">
                <PageBreadcrumb backLink={backLink}>
                  <LoadingSkeleton className="my-1 h-6 w-64 max-w-full" />
                </PageBreadcrumb>
                <LoadingBadge label={labels.loading} />
              </div>
              <LoadingSkeleton className="h-5 w-48 max-w-full" />
            </header>
            <div aria-busy="true" className="space-y-6">
              <LoadingSkeleton className="h-12 w-full" />
              <label className="block space-y-2 text-sm font-medium">
                <span>{labels.reply}</span>
                <textarea disabled className={cn(inputClass, "min-h-32 resize-y")} />
              </label>
            </div>
          </>
        ) : (
          <DetailContent key={props.ticket.id} {...props} backLink={backLink} />
        )}
      </article>
    </ActionToastProvider>
  );
}
