"use client";
import { PlusIcon, SettingsIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { ComponentType } from "react";
import { Temporal } from "temporal-polyfill";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button } from "@/components/buttons";
import { Link, type LinkProps } from "@/components/link";
import { LoadingSkeleton } from "@/components/loading-indicator";
import { NativeSelect } from "@/components/native-select";
import { Calendar, getCalendarRange, type CalendarView } from "@/components/plugins/calendar";
import {
  getReservationLabels,
  type ReservationLabels,
} from "@/components/plugins/reservations/labels";
import {
  catalog,
  loadReservationCalendar,
  localDate,
  previewReservationMove,
  reservationEvent,
} from "@/components/plugins/reservations/model";
import {
  BookingFormSkeleton,
  BookingForm,
  RescheduleDialog,
} from "@/components/plugins/reservations/public";
import type {
  Reservation,
  ReservationAdminRecord,
  ReservationCalendarState,
  ReservationCalendarView,
  ReservationFilters,
  ReservationSlot,
  ReservationStatus,
  ReservationsAdminClient,
  ReservationsPublicClient,
} from "@/components/plugins/reservations/types";
import {
  buttonClass,
  primaryClass,
  fieldClass,
  pageClass,
  Field,
  Status,
  reservationStatusClass,
  formatDateTime,
  formatTime,
  ErrorNotice,
  ReservationRefresh,
  message,
  Modal,
  ReservationSummary,
  useReservationLoad,
} from "@/components/plugins/reservations/ui";
import { RefreshButton, ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { TableStatusFilter } from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

import "./calendar.css";

const calendarViews = {
  reservationsYear: "year",
  reservationsMonth: "month",
  timeGridWeek: "week",
  timeGridDay: "day",
  listWeek: "list",
} as const satisfies Record<ReservationCalendarView, CalendarView>;
const reservationViews = {
  year: "reservationsYear",
  month: "reservationsMonth",
  week: "timeGridWeek",
  day: "timeGridDay",
  list: "listWeek",
} as const satisfies Record<CalendarView, ReservationCalendarView>;

export interface ReservationsCalendarProps {
  client: ReservationsAdminClient;
  locale?: string;
  labels?: Partial<ReservationLabels>;
  initialDate?: string;
  calendarState?: ReservationCalendarState;
  onCalendarStateChange?: (state: ReservationCalendarState) => void;
  page?: number;
  onPageChange?: (page: number) => void;
  filters?: ReservationFilters;
  onFiltersChange?: (filters: ReservationFilters) => void;
  newHref: string;
  settingsHref?: string;
  canManage?: boolean;
  className?: string;
  linkComponent?: ComponentType<LinkProps>;
}

function useStaffReservations(
  client: ReservationsAdminClient,
  load: () => Promise<{ items: ReservationAdminRecord[]; hasMore: boolean }>,
  listView: boolean,
) {
  const [restart, setRestart] = useState(0);
  const scope = useMemo(() => ({ client, load, restart }), [client, load, restart]);
  const data = useReservationLoad(load);
  const displayed = data.value ?? (listView ? data.previousValue : undefined);
  const mutation = useOptimisticAction(displayed?.items, scope);
  const [selection, setSelection] = useState<{
    scope: typeof scope;
    record: ReservationAdminRecord;
  }>();
  const [dialog, setDialog] = useState<"move" | "cancelled" | "rejected" | "link">();
  const [previousScope, setPreviousScope] = useState(scope);
  if (previousScope !== scope) {
    setPreviousScope(scope);
    setSelection(undefined);
    setDialog(undefined);
  }
  const selected =
    selection?.scope === scope
      ? (mutation.value?.find((row) => row.id === selection.record.id) ?? selection.record)
      : undefined;
  const setSelected = (record?: ReservationAdminRecord) =>
    setSelection(record ? { scope, record } : undefined);
  function refresh() {
    mutation.invalidate();
    setRestart((value) => value + 1);
    setSelected(undefined);
    setDialog(undefined);
    data.reload();
  }
  function run<T extends Reservation | void>(
    write: () => Promise<T>,
    preview: (
      rows: ReservationAdminRecord[] | undefined,
    ) => ReservationAdminRecord[] | undefined = (rows) => rows,
  ) {
    return mutation.run(preview, write, (saved) => {
      if (saved)
        data.setValue((result) => ({
          ...result,
          items: result.items.map((row) => (row.id === saved.id ? { ...row, ...saved } : row)),
        }));
      setSelected(undefined);
      setDialog(undefined);
      data.reload();
    });
  }
  return {
    data,
    bookings: mutation.value,
    selected,
    setSelected,
    dialog,
    setDialog,
    refresh,
    run,
    pending: mutation.pending,
    error: mutation.error,
  };
}

export function ReservationsCalendar({
  client,
  locale = "en",
  labels: overrides,
  initialDate,
  calendarState,
  onCalendarStateChange,
  page: controlledPage,
  onPageChange,
  filters: controlledFilters,
  onFiltersChange,
  newHref,
  settingsHref,
  canManage = true,
  className,
  linkComponent: HostLink = Link,
}: ReservationsCalendarProps) {
  const [localState, setLocalState] = useState<ReservationCalendarState | undefined>();
  const current = calendarState ?? localState;
  const view = calendarViews[current?.view ?? "listWeek"];
  const listView = view === "list";
  const [localPage, setLocalPage] = useState(1);
  const page = controlledPage ?? localPage;
  function changePage(next: number) {
    setLocalPage(next);
    onPageChange?.(next);
  }
  const [localFilters, setLocalFilters] = useState<ReservationFilters>({});
  const filters = controlledFilters ?? localFilters;
  const { resourceId, serviceId, status } = filters;
  function changeFilters(next: ReservationFilters) {
    setLocalPage(1);
    setLocalFilters(next);
    onFiltersChange?.(next);
  }
  const load = useCallback(() => client.configuration(), [client]);
  const config = useReservationLoad(load);
  const labels = getReservationLabels(overrides, config.value?.mode);
  const timeZone = config.value?.settings.timeZone ?? "UTC";
  const date = current?.date ?? initialDate ?? Temporal.Now.plainDateISO(timeZone).toString();
  const range = getCalendarRange({ view, date }, timeZone);
  const waitingForZone = !listView && !config.value;
  const from = range?.from;
  const to = range?.to;
  const loadBookings = useCallback(async () => {
    if (!from || !to) return client.listPage({ page, resourceId, serviceId, status });
    if (waitingForZone) return { items: [], hasMore: false };
    return {
      items: await loadReservationCalendar(client, { from, to, resourceId, serviceId, status }),
      hasMore: false,
    };
  }, [client, waitingForZone, page, from, to, resourceId, serviceId, status]);
  const changes = useStaffReservations(client, loadBookings, listView);
  const { data, bookings, selected, setSelected, dialog, setDialog, refresh } = changes;
  function setStatus(id: string, version: number, status: ReservationStatus) {
    return changes.run(
      () => client.setStatus(id, version, status),
      (rows) => rows?.map((row) => (row.id === id ? { ...row, status } : row)),
    );
  }
  const action = {
    busy: changes.pending || data.loading,
    error: changes.error,
    run: (write: () => Promise<unknown>) => write().catch(() => {}),
  };
  const moveAvailability = useCallback(
    (query: { date: string; resourceId?: string; departureDate?: string }) =>
      client.availability({
        ...query,
        serviceId: selected?.serviceId ?? "",
        reservationId: selected?.id,
      }),
    [client, selected?.id, selected?.serviceId],
  );
  const moveSave = (
    input: Parameters<ReservationsAdminClient["reschedule"]>[1],
    slot: ReservationSlot,
  ) => {
    const id = selected?.id ?? "";
    return changes.run(
      () => client.reschedule(id, input),
      (rows) =>
        rows?.map((row) =>
          row.id === id
            ? {
                ...row,
                ...previewReservationMove(
                  row,
                  input,
                  slot,
                  timeZone,
                  config.value?.resources.find((resource) => resource.id === input.resourceId)
                    ?.name ?? labels.anyResource,
                ),
              }
            : row,
        ),
    );
  };
  return (
    <section className={cn(pageClass, className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold">{labels.calendar}</h1>
        <div className="flex flex-wrap gap-2">
          <RefreshButton
            label={labels.refresh}
            loadingLabel={labels.loading}
            loading={config.loading || data.loading}
            error={
              config.error || data.error ? message(config.error ?? data.error, labels) : undefined
            }
            errorLabel={labels.refreshError}
            onRefresh={() => {
              if (config.error) config.reload();
              refresh();
            }}
          />
          {
            <TableStatusFilter
              status={status}
              onChange={(status) => changeFilters({ ...filters, status })}
              label={labels.filterByStatus}
              allLabel={labels.allStatuses}
              options={(["pending", "confirmed", "rejected", "cancelled"] as const).map(
                (value) => ({
                  value,
                  label: labels[value],
                  className: reservationStatusClass[value],
                }),
              )}
            />
          }
          {settingsHref && (
            <HostLink className={buttonClass} href={settingsHref}>
              <SettingsIcon className="size-4 shrink-0" aria-hidden="true" />
              {labels.settingsAction}
            </HostLink>
          )}
          {canManage &&
            (config.value?.services.some((s) => s.active && !s.archived) ? (
              <HostLink className={primaryClass} href={newHref}>
                <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                {labels.createAction ?? labels.newBooking}
              </HostLink>
            ) : (
              <Button variant="primary" disabled>
                <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                {labels.createAction ?? labels.newBooking}
              </Button>
            ))}
        </div>
      </div>
      <ErrorNotice error={action.error} labels={labels} />
      {
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={labels.resource}>
              <NativeSelect
                className={fieldClass}
                value={resourceId ?? ""}
                disabled={!config.value}
                onChange={(e) =>
                  changeFilters({ ...filters, resourceId: e.target.value || undefined })
                }
              >
                <option value="">{labels.all}</option>
                {(config.value?.resources ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={labels.service}>
              <NativeSelect
                className={fieldClass}
                value={serviceId ?? ""}
                disabled={!config.value}
                onChange={(e) =>
                  changeFilters({ ...filters, serviceId: e.target.value || undefined })
                }
              >
                <option value="">{labels.all}</option>
                {(config.value?.services ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="text-sm text-muted-foreground">
            {labels.timeZone}:{" "}
            {config.value?.settings.timeZone ?? (
              <LoadingSkeleton className="inline-block h-4 w-24 align-middle" />
            )}
          </div>
        </>
      }
      <Calendar
        className="reservations-calendar"
        state={{ view, date }}
        onStateChange={({ view, date }) => {
          const next = { view: reservationViews[view], date };
          setLocalState(next);
          onCalendarStateChange?.(next);
        }}
        timeZone={timeZone}
        locale={locale}
        labels={{ ...labels, list: labels.agenda }}
        loading={data.loading || config.loading}
        failed={!!(data.error || config.error)}
        feedback={null}
        events={
          config.value
            ? bookings?.map((reservation) => ({
                ...reservationEvent(reservation),
                reservation,
                title: `${reservation.customer.name} · ${reservation.serviceName} · ${reservation.resourceName} · ${labels[reservation.status]}${reservation.outsideHours ? ` · ${labels.outsideHours}` : ""}`,
                className: cn(
                  `reservation-${reservation.status}`,
                  reservationStatusClass[reservation.status],
                ),
              }))
            : undefined
        }
        onEventSelect={({ reservation }) => setSelected(reservation)}
        renderEvent={({ reservation }) => (
          <>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block text-sm font-medium wrap-anywhere">
                {reservation.customer.name} · {reservation.serviceName} · {reservation.resourceName}
              </span>
              <span className="block text-sm text-muted-foreground">
                {formatDateTime(reservation.startsAt, locale, timeZone)} –{" "}
                {localDate(reservation.startsAt, timeZone) ===
                localDate(reservation.endsAt, timeZone)
                  ? formatTime(reservation.endsAt, locale, timeZone)
                  : formatDateTime(reservation.endsAt, locale, timeZone)}
              </span>
              {reservation.outsideHours && (
                <span className="block text-sm">{labels.outsideHours}</span>
              )}
            </span>
            <Status status={reservation.status} labels={labels} />
          </>
        )}
        listFooter={
          <TablePagination
            page={page}
            label={labels.pagination}
            previousLabel={labels.previousPage}
            nextLabel={labels.nextPage}
            previousDisabled={page <= 1}
            nextDisabled={!data.value?.hasMore}
            disabled={data.loading || changes.pending}
            onPrevious={() => changePage(page - 1)}
            onNext={() => changePage(page + 1)}
          />
        }
      />
      {selected && !dialog && (
        <Modal
          closeLabel={labels.close}
          title={selected.customer.name}
          description={
            selected.customer.email +
            (selected.customer.phone ? ` · ${selected.customer.phone}` : "")
          }
          onClose={() => setSelected(undefined)}
          busy={action.busy}
        >
          <ReservationSummary reservation={selected} locale={locale} labels={labels} />
          <ErrorNotice error={action.error} labels={labels} />
          {selected.outsideHours && (
            <output className="block text-sm text-destructive">{labels.outsideHours}</output>
          )}
          {selected.emailFailed && <ErrorBadge polite>{labels.emailFailed}</ErrorBadge>}
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            {canManage && (
              <>
                {(selected.status === "pending" || selected.status === "confirmed") && (
                  <Button
                    variant="destructive"
                    className="me-auto"
                    disabled={action.busy || changes.pending}
                    onClick={() => setDialog("cancelled")}
                  >
                    {labels.cancel}
                  </Button>
                )}
                {selected.status === "pending" && (
                  <>
                    <Button
                      variant="primary"
                      disabled={action.busy || changes.pending}
                      onClick={() => {
                        void action.run(async () => {
                          await setStatus(selected.id, selected.version, "confirmed");
                        });
                      }}
                    >
                      {labels.approve}
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={action.busy || changes.pending}
                      onClick={() => setDialog("rejected")}
                    >
                      {labels.reject}
                    </Button>
                  </>
                )}
                {selected.emailFailed && (
                  <Button
                    disabled={action.busy || changes.pending}
                    onClick={() => {
                      void action.run(async () => {
                        await changes.run(() => client.retryEmail(selected.id));
                      });
                    }}
                  >
                    {labels.retryEmail}
                  </Button>
                )}
                <Button
                  variant="destructive"
                  disabled={action.busy || changes.pending}
                  onClick={() => setDialog("link")}
                >
                  {labels.revokeLink}
                </Button>
                {(selected.status === "pending" || selected.status === "confirmed") && (
                  <Button
                    disabled={action.busy || changes.pending}
                    onClick={() => setDialog("move")}
                  >
                    {labels.reschedule}
                  </Button>
                )}
              </>
            )}
          </div>
        </Modal>
      )}
      {selected && (dialog === "cancelled" || dialog === "rejected" || dialog === "link") && (
        <Modal
          closeLabel={labels.close}
          title={
            dialog === "link"
              ? labels.revokeLink
              : dialog === "cancelled"
                ? labels.cancel
                : labels.reject
          }
          description={
            dialog === "link"
              ? labels.revokeConfirm
              : dialog === "cancelled"
                ? labels.cancelConfirm
                : labels.rejectConfirm
          }
          onClose={() => setDialog(undefined)}
          busy={action.busy}
        >
          <ErrorNotice error={action.error} labels={labels} />
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap gap-2 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            <Button
              className="hover:bg-primary/5 hover:text-primary"
              disabled={action.busy || changes.pending}
              onClick={() => setDialog(undefined)}
            >
              {labels.back}
            </Button>
            <Button
              variant="destructive"
              disabled={action.busy || changes.pending}
              onClick={() => {
                void action.run(async () => {
                  if (dialog === "link")
                    await changes.run(() => client.revokeLink(selected.id, selected.version));
                  else {
                    const status = dialog;
                    setDialog(undefined);
                    await setStatus(selected.id, selected.version, status);
                  }
                });
              }}
            >
              {dialog === "link"
                ? labels.revokeLink
                : dialog === "cancelled"
                  ? labels.cancel
                  : labels.reject}
            </Button>
          </div>
        </Modal>
      )}
      {selected && dialog === "move" && (
        <RescheduleDialog
          reservation={selected}
          timeZone={config.value?.settings.timeZone ?? selected.timeZone}
          resources={
            config.value?.resources.filter(
              (r) =>
                r.active &&
                !r.archived &&
                config.value?.services
                  .find((s) => s.id === selected.serviceId)
                  ?.resourceIds.includes(r.id),
            ) ?? []
          }
          locale={locale}
          labels={labels}
          availability={moveAvailability}
          onSave={moveSave}
          onClose={() => setDialog(undefined)}
        />
      )}
    </section>
  );
}

export interface ReservationNewPageProps {
  client: ReservationsAdminClient;
  backHref: string;
  onBooked: (reservation: Reservation) => void;
  locale?: string;
  labels?: Partial<ReservationLabels>;
  initialDate?: string;
  className?: string;
  linkComponent?: ComponentType<LinkProps>;
}

export function ReservationNewPage({
  client,
  backHref,
  onBooked,
  locale = "en",
  labels: overrides,
  initialDate,
  className,
  linkComponent: HostLink = Link,
}: ReservationNewPageProps) {
  const load = useCallback(() => client.configuration(), [client]);
  const config = useReservationLoad(load);
  const labels = getReservationLabels(overrides, config.value?.mode);
  const staffClient = useMemo<ReservationsPublicClient>(
    () => ({
      catalog: async () => catalog(await client.configuration()),
      availability: (q) => client.availability(q),
      monthAvailability: client.monthAvailability?.bind(client),
      book: (input) => client.book(input),
    }),
    [client],
  );
  return (
    <section className={cn(pageClass, className)}>
      <PageBreadcrumb
        backLink={
          <BreadcrumbLink linkComponent={HostLink} href={backHref}>
            {labels.back}
          </BreadcrumbLink>
        }
      >
        <h1 className="font-serif text-3xl font-semibold">{labels.newBooking}</h1>
      </PageBreadcrumb>
      <ReservationRefresh data={config} labels={labels} />
      {config.error ? null : !config.value ? (
        <BookingFormSkeleton labels={labels} />
      ) : !catalog(config.value).services.length ? (
        <output className="block">{labels.emptyServices}</output>
      ) : (
        <BookingForm
          staff
          client={staffClient}
          catalog={catalog(config.value)}
          locale={locale}
          labels={labels}
          initialDate={initialDate}
          onBooked={onBooked}
        />
      )}
    </section>
  );
}
