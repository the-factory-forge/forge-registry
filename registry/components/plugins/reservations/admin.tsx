"use client";
import FullCalendar, { useCalendarController, type DatesSetInfo } from "@fullcalendar/react";
import classicTheme from "@fullcalendar/react/themes/classic";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  RefreshCwIcon,
  SettingsIcon,
} from "lucide-react";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import type { ComponentType } from "react";
import { Temporal } from "temporal-polyfill";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { Link, type LinkProps } from "@/components/link";
import { LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { NativeSelect } from "@/components/native-select";
import {
  getReservationLabels,
  type ReservationLabels,
} from "@/components/plugins/reservations/labels";
import {
  catalog,
  loadReservationCalendar,
  localDate,
  previewReservationMove,
  reservationDayCounts,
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
  ReservationRange,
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
  DatePicker,
  Status,
  reservationStatusClass,
  formatDateTime,
  formatTime,
  ErrorNotice,
  Modal,
  ReservationSummary,
  useReservationLoad,
} from "@/components/plugins/reservations/ui";
import { ReservationYearView } from "@/components/plugins/reservations/year";
import { ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { TableStatusFilter } from "@/components/table-status-filter";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

import "./calendar.css";

const subscribe = () => () => {};
const mobileSnapshot = () => window.matchMedia("(max-width: 639px)").matches;
function subscribeMobile(callback: () => void) {
  const query = window.matchMedia("(max-width: 639px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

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
  const calendar = useCalendarController();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const mobile = useSyncExternalStore(subscribeMobile, mobileSnapshot, () => false);
  const [view, setView] = useState(calendarState?.view ?? "listWeek");
  const activeView = calendarState?.view ?? view;
  const listView = activeView === "listWeek";
  const [localPage, setLocalPage] = useState(1);
  const page = controlledPage ?? localPage;
  function changePage(next: number) {
    setLocalPage(next);
    onPageChange?.(next);
  }
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [localFilters, setLocalFilters] = useState<ReservationFilters>({});
  const filters = controlledFilters ?? localFilters;
  const { resourceId, serviceId, status } = filters;
  function changeFilters(next: ReservationFilters) {
    setLocalPage(1);
    setLocalFilters(next);
    onFiltersChange?.(next);
  }
  const [range, setRange] = useState<ReservationRange>(() => {
    const from = initialDate ? new Date(`${initialDate}T00:00:00Z`) : new Date();
    return { from: from.toISOString(), to: new Date(from.getTime() + 7 * 86400000).toISOString() };
  });
  const load = useCallback(() => client.configuration(), [client]);
  const config = useReservationLoad(load);
  const labels = getReservationLabels(overrides, config.value?.mode);
  const timeZone = config.value?.settings.timeZone ?? "UTC";
  const loadBookings = useCallback(async () => {
    if (listView) return client.listPage({ page, resourceId, serviceId, status });
    return {
      items: await loadReservationCalendar(client, { ...range, resourceId, serviceId, status }),
      hasMore: false,
    };
  }, [client, listView, page, range, resourceId, serviceId, status]);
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
  const datesSet = (info: DatesSetInfo) => {
    const nextView = info.view.type as ReservationCalendarView;
    const date = localDate(info.view.calendar.getDate().toISOString(), timeZone);
    setView(nextView);
    setSelectedDate(date);
    if (calendarState && (calendarState.view !== nextView || calendarState.date !== date)) {
      onCalendarStateChange?.({ view: nextView, date });
    } else if (!calendarState) onCalendarStateChange?.({ view: nextView, date });
    if (nextView === "listWeek") return;
    setRange((r) => {
      const start = Temporal.PlainDate.from(
        localDate(info.view.currentStart.toISOString(), timeZone),
      );
      const gridStart = start.subtract({ days: start.dayOfWeek - 1 });
      const from =
        nextView === "reservationsMonth"
          ? gridStart.toZonedDateTime(timeZone).toInstant().toString()
          : info.start.toISOString();
      const to =
        nextView === "reservationsMonth"
          ? gridStart.add({ days: 42 }).toZonedDateTime(timeZone).toInstant().toString()
          : info.end.toISOString();
      return r.from === from && r.to === to ? r : { ...r, from, to };
    });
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
          <IconButton label={labels.refresh} onClick={refresh}>
            <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
          </IconButton>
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
      <ErrorNotice error={config.error ?? data.error ?? action.error} labels={labels} />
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
      <Tabs.Root
        value={activeView}
        onValueChange={(next: ReservationCalendarView) => {
          if (calendarState && onCalendarStateChange)
            onCalendarStateChange({ ...calendarState, view: next });
          else if (mounted && config.value) calendar.changeView(next);
          else setView(next);
        }}
        className="reservations-calendar min-w-0 rounded-xl border border-border p-3"
      >
        <Tabs.List aria-label={labels.calendar} className="mb-4">
          <Tabs.Tab value="reservationsYear">{labels.year}</Tabs.Tab>
          <Tabs.Tab value="reservationsMonth">{labels.month}</Tabs.Tab>
          <Tabs.Tab value="timeGridWeek">{labels.week}</Tabs.Tab>
          <Tabs.Tab value="timeGridDay">{labels.day}</Tabs.Tab>
          <Tabs.Tab value="listWeek">{labels.agenda}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value={activeView} className="min-w-0 overflow-x-auto">
          {((!data.value && !listView) || !config.value) && !data.error && !config.error && (
            <div aria-busy="true" className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <LoadingSkeleton className="h-8 w-40" />
                <LoadingBadge label={labels.loading} />
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 35 }, (_, index) => (
                  <LoadingSkeleton key={index} className="h-12 sm:h-20" />
                ))}
              </div>
            </div>
          )}
          {mounted && config.value && (
            <>
              <FullCalendar
                key={calendarState ? `${calendarState.view}/${calendarState.date}` : undefined}
                controller={calendar}
                plugins={[classicTheme, timeGridPlugin]}
                initialView={activeView}
                initialDate={calendarState?.date ?? initialDate}
                locale={locale}
                timeZone={config.value.settings.timeZone}
                headerToolbar={{
                  start: listView
                    ? ""
                    : view === "reservationsMonth"
                      ? "today"
                      : "previousPeriod,nextPeriod today",
                  center: listView || view === "reservationsMonth" ? "" : "title",
                  end: "",
                }}
                toolbarElements={{
                  previousPeriod: () => (
                    <IconButton
                      label={labels.previous}
                      disabled={calendar.getButtonState().prev?.isDisabled}
                      onClick={() => calendar.prev()}
                    >
                      <ChevronLeftIcon className="size-4 shrink-0" aria-hidden="true" />
                    </IconButton>
                  ),
                  nextPeriod: () => (
                    <IconButton
                      label={labels.next}
                      disabled={calendar.getButtonState().next?.isDisabled}
                      onClick={() => calendar.next()}
                    >
                      <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
                    </IconButton>
                  ),
                }}
                views={{
                  listWeek: { duration: { days: 1 }, content: () => null },
                  reservationsMonth: {
                    duration: { months: 1 },
                    dateAlignment: "month",
                    dateIncrement: { months: 1 },
                    content: () => null,
                  },
                  reservationsYear: {
                    duration: { months: 12 },
                    dateAlignment: "month",
                    dateIncrement: { years: 1 },
                    titleFormat: { month: "short", year: "numeric" },
                    content: (info) =>
                      data.value ? (
                        <ReservationYearView
                          key={info.view.currentStart.toISOString()}
                          start={localDate(info.view.currentStart.toISOString(), timeZone)}
                          reservations={bookings ?? []}
                          timeZone={timeZone}
                          locale={locale}
                          labels={labels}
                          onSelectDate={(date) =>
                            info.view.calendar.changeView("timeGridDay", date)
                          }
                        />
                      ) : null,
                  },
                }}
                viewClass={listView || view === "reservationsMonth" ? "hidden" : undefined}
                toolbarClass="flex flex-wrap items-center justify-between gap-3 mb-4"
                toolbarSectionClass="flex min-w-0 max-w-full flex-wrap items-center gap-2"
                buttonGroupClass="flex min-w-0 max-w-full flex-wrap items-center gap-2"
                toolbarTitleClass="max-w-full text-lg font-semibold whitespace-normal"
                buttonClass={buttonClass}
                todayText={labels.today}
                monthText={labels.month}
                weekTextLong={labels.week}
                dayText={labels.day}
                prevHint={labels.previous}
                nextHint={labels.next}
                todayHint={labels.today}
                height={
                  mobile || listView || view === "reservationsYear" || view === "reservationsMonth"
                    ? "auto"
                    : 640
                }
                firstDay={1}
                allDaySlot={false}
                slotMinTime="00:00:00"
                slotMaxTime="24:00:00"
                scrollTime="08:00:00"
                editable={false}
                eventInteractive
                noEventsText={labels.emptyCalendar}
                datesSet={datesSet}
                eventClass={(info) =>
                  cn(
                    `reservation-${String(info.event.extendedProps.status)}`,
                    "rounded-md border px-1 text-xs focus-visible:outline-2 focus-visible:outline-ring",
                    info.event.extendedProps.status === "pending"
                      ? "bg-status-pending text-status-pending-foreground"
                      : info.event.extendedProps.status === "confirmed"
                        ? "bg-status-success text-status-success-foreground"
                        : "bg-status-canceled text-status-canceled-foreground",
                  )
                }
                events={(bookings ?? []).map((r) => ({
                  id: r.id,
                  start: r.startsAt,
                  end: r.endsAt,
                  title: `${r.customer.name} · ${r.serviceName} · ${r.resourceName} · ${labels[r.status]}${r.outsideHours ? ` · ${labels.outsideHours}` : ""}`,
                  extendedProps: { status: r.status },
                }))}
                eventClick={(info) => setSelected(bookings?.find((r) => r.id === info.event.id))}
              />
              {listView && (
                <section aria-label={labels.agenda} aria-busy={data.loading} className="space-y-3">
                  <ReservationRows
                    reservations={bookings}
                    error={data.error}
                    loading={data.loading || Boolean(data.error)}
                    locale={locale}
                    timeZone={timeZone}
                    labels={labels}
                    emptyLabel={labels.emptyList}
                    onSelect={setSelected}
                  />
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
                </section>
              )}
              {view === "reservationsMonth" && (
                <ReservationMonthView
                  date={calendarState?.date ?? selectedDate ?? localDate(range.from, timeZone)}
                  reservations={bookings}
                  error={data.error}
                  timeZone={timeZone}
                  locale={locale}
                  labels={labels}
                  onDateChange={(date) => {
                    setSelectedDate(date);
                    if (calendarState) onCalendarStateChange?.({ view: "reservationsMonth", date });
                    else calendar.gotoDate(date);
                  }}
                  onSelect={setSelected}
                />
              )}
            </>
          )}
        </Tabs.Panel>
      </Tabs.Root>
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
      <ErrorNotice error={config.error} labels={labels} />
      {config.error ? (
        <IconButton label={labels.refresh} onClick={config.reload}>
          <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
        </IconButton>
      ) : !config.value ? (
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

function ReservationMonthView({
  date,
  reservations,
  error,
  timeZone,
  locale,
  labels,
  onDateChange,
  onSelect,
}: {
  date: string;
  reservations?: ReservationAdminRecord[];
  error: unknown;
  timeZone: string;
  locale: string;
  labels: ReservationLabels;
  onDateChange: (date: string) => void;
  onSelect: (reservation: ReservationAdminRecord) => void;
}) {
  const counts = useMemo(
    () => reservationDayCounts(reservations ?? [], timeZone),
    [reservations, timeZone],
  );
  const rows = reservations?.filter((reservation) =>
    reservationDayCounts([reservation], timeZone).has(date),
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <DatePicker
        date={date}
        month={Temporal.PlainDate.from(date).with({ day: 1 }).toString()}
        onChange={onDateChange}
        onMonthChange={onDateChange}
        counts={reservations ? counts : undefined}
        locale={locale}
        labels={labels}
        showInput={false}
      />
      <section className="min-w-0 space-y-3" aria-busy={!reservations && !error}>
        <h2 className="font-medium">
          {new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(
            new Date(`${date}T12:00:00Z`),
          )}
        </h2>
        <ReservationRows
          reservations={rows}
          error={error}
          locale={locale}
          timeZone={timeZone}
          labels={labels}
          emptyLabel={labels.emptyCalendar}
          onSelect={onSelect}
        />
      </section>
    </div>
  );
}

function ReservationRows({
  reservations,
  error,
  loading = false,
  locale,
  timeZone,
  labels,
  emptyLabel,
  onSelect,
}: {
  reservations?: ReservationAdminRecord[];
  error: unknown;
  loading?: boolean;
  locale: string;
  timeZone: string;
  labels: ReservationLabels;
  emptyLabel: string;
  onSelect: (reservation: ReservationAdminRecord) => void;
}) {
  return (
    <div className="min-h-40">
      {!reservations ? (
        error ? (
          <ErrorBadge polite>{labels.error}</ErrorBadge>
        ) : (
          <LoadingBadge label={labels.loading} />
        )
      ) : !reservations.length ? (
        <output>{emptyLabel}</output>
      ) : (
        <ul className="divide-y divide-border">
          {reservations.map((reservation) => (
            <li key={reservation.id}>
              <Button
                variant="plain"
                className="flex w-full cursor-pointer flex-wrap items-start justify-between gap-2 rounded-lg px-2 py-3 text-left focus-visible:outline-2 focus-visible:outline-ring enabled:hover:bg-accent disabled:cursor-not-allowed"
                disabled={loading}
                onClick={() => onSelect(reservation)}
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block text-sm font-medium wrap-anywhere">
                    {reservation.customer.name} · {reservation.serviceName} ·{" "}
                    {reservation.resourceName}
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
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
