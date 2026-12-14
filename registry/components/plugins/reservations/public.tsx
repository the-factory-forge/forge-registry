"use client";
import { RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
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
  addMinutes,
  localDate,
  stayNights,
  previewReservationMove,
} from "@/components/plugins/reservations/model";
import type {
  Reservation,
  ReservationCatalog,
  ReservationManagementClient,
  ReservationsPublicClient,
  ReservationSlot,
} from "@/components/plugins/reservations/types";
import {
  fieldClass,
  pageClass,
  panelClass,
  Field,
  DatePicker,
  StayDatePicker,
  ErrorNotice,
  formatDateTime,
  Modal,
  ReservationSummary,
  SlotPicker,
  useReservationAction,
  useReservationLoad,
} from "@/components/plugins/reservations/ui";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

export interface ReservationBookingPageProps {
  client: ReservationsPublicClient;
  locale?: string;
  labels?: Partial<ReservationLabels>;
  initialDate?: string;
  onBooked?: (reservation: Reservation) => void;
  className?: string;
}

export function ReservationBookingPage({
  client,
  locale = "en",
  labels: overrides,
  initialDate,
  onBooked,
  className,
}: ReservationBookingPageProps) {
  const load = useCallback(() => client.catalog(), [client]);
  const data = useReservationLoad(load);
  const labels = getReservationLabels(overrides, data.value?.mode);
  const [receipt, setReceipt] = useState<Reservation>();
  return (
    <section className={cn(pageClass, className)}>
      <h1 className="font-serif text-3xl font-semibold">{labels.booking}</h1>
      <ErrorNotice error={data.error} labels={labels} />
      {data.error ? (
        <IconButton label={labels.refresh} onClick={data.reload}>
          <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
        </IconButton>
      ) : !data.value ? (
        <BookingFormSkeleton labels={labels} />
      ) : receipt ? (
        <div className={cn(panelClass, "space-y-5")}>
          <output className="block">{labels.booked}</output>
          <ReservationSummary reservation={receipt} locale={locale} labels={labels} />
          <Button onClick={() => setReceipt(undefined)}>{labels.another}</Button>
        </div>
      ) : !data.value.services.length ? (
        <output className="block">{labels.emptyServices}</output>
      ) : (
        <BookingForm
          client={client}
          catalog={data.value}
          labels={labels}
          locale={locale}
          initialDate={initialDate}
          onBooked={(value) => {
            setReceipt(value);
            onBooked?.(value);
          }}
        />
      )}
    </section>
  );
}

export function BookingFormSkeleton({ labels }: { labels: ReservationLabels }) {
  return (
    <div aria-busy="true" className="space-y-5">
      <div className="flex justify-end">
        <LoadingBadge label={labels.loading} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[labels.service, labels.resource].map((label) => (
          <Field key={label} label={label}>
            <NativeSelect className={fieldClass} disabled>
              <option value="">{labels.loading}</option>
            </NativeSelect>
          </Field>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className={cn(panelClass, "space-y-4")}>
          <p className="font-medium">{labels.date}</p>
          <LoadingSkeleton className="h-64 w-full" />
        </div>
        <div className={cn(panelClass, "space-y-4")}>
          <p className="font-medium">{labels.time}</p>
          <LoadingSkeleton className="h-10 w-full" />
          <LoadingSkeleton className="h-10 w-full" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[labels.name, labels.email, labels.phone].map((label) => (
          <Field key={label} label={label}>
            <input className={fieldClass} disabled />
          </Field>
        ))}
      </div>
      <Button variant="primary" disabled>
        {labels.review}
      </Button>
    </div>
  );
}

/** Also used by the staff creation page. The host binds an authorized client. */
export function BookingForm({
  client,
  catalog,
  labels,
  locale,
  initialDate,
  onBooked,
  staff = false,
}: {
  client: ReservationsPublicClient;
  catalog: ReservationCatalog;
  labels: ReservationLabels;
  locale: string;
  initialDate?: string;
  onBooked: (reservation: Reservation) => void;
  staff?: boolean;
}) {
  const [serviceId, setServiceId] = useState(catalog.services[0]?.id ?? "");
  const [resourceId, setResourceId] = useState("");
  const [date, setDate] = useState(
    () => initialDate ?? localDate(new Date().toISOString(), catalog.settings.timeZone),
  );
  const [departureDate, setDepartureDate] = useState(() =>
    Temporal.PlainDate.from(date)
      .add({ days: catalog.services[0]?.mode === "stay" ? catalog.services[0].minNights : 1 })
      .toString(),
  );
  const [startsAt, setStartsAt] = useState("");
  const [customer, setCustomer] = useState({ name: "", email: "", phone: "" });
  const [reviewing, setReviewing] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const serviceSelect = useRef<HTMLSelectElement>(null);
  const wasReviewing = useRef(false);
  useEffect(() => {
    if (reviewing) reviewHeading.current?.focus();
    else if (wasReviewing.current) serviceSelect.current?.focus();
    wasReviewing.current = reviewing;
  }, [reviewing]);
  const request = useRef<{ input: string; id: string } | null>(null);
  const action = useReservationAction(client);
  const service = catalog.services.find((s) => s.id === serviceId);
  const stay = catalog.mode === "stay";
  const availability = useCallback(
    (selectedDate: string) =>
      client.availability({
        serviceId,
        resourceId: resourceId || undefined,
        date: selectedDate,
        ...(stay ? { departureDate } : {}),
      }),
    [client, serviceId, resourceId, stay, departureDate],
  );
  const loadSlots = useCallback(() => availability(date), [availability, date]);
  const monthAvailability = useMemo(() => {
    const load = client.monthAvailability?.bind(client);
    return load
      ? (month: string) => load({ serviceId, resourceId: resourceId || undefined, month })
      : undefined;
  }, [client, serviceId, resourceId]);
  const slots = useReservationLoad(loadSlots);
  const selectedSlot = slots.value?.find((slot) => slot.startsAt === startsAt);
  const zone = catalog.settings.timeZone;
  const resource = catalog.resources.find((r) => r.id === resourceId);
  const selectDate = (value: string) => {
    setDate(value);
    setStartsAt("");
    setReviewing(false);
  };
  if (!service) return <output className="block">{labels.emptyServices}</output>;
  return (
    <form
      onKeyDownCapture={submitFormOnShortcut}
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!reviewing && !staff) {
          setReviewing(true);
          return;
        }
        void action.run(async () => {
          const value = {
            serviceId,
            resourceId: resourceId || undefined,
            startsAt,
            ...(stay ? { departureDate } : {}),
            customer,
            locale,
          };
          const fingerprint = JSON.stringify(value);
          if (request.current?.input !== fingerprint)
            request.current = { input: fingerprint, id: crypto.randomUUID() };
          try {
            return await client.book({ ...value, requestId: request.current.id });
          } catch (error) {
            if (action.isCurrent()) {
              setReviewing(false);
              slots.reload();
            }
            throw error;
          }
        }, onBooked);
      }}
    >
      <ErrorNotice error={action.error} labels={labels} />
      {!reviewing ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={labels.service}>
              <NativeSelect
                ref={serviceSelect}
                className={fieldClass}
                value={serviceId}
                disabled={action.busy}
                onChange={(e) => {
                  setServiceId(e.target.value);
                  setResourceId("");
                  setStartsAt("");
                }}
              >
                {catalog.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={labels.resource}>
              <NativeSelect
                className={fieldClass}
                value={resourceId}
                disabled={action.busy}
                onChange={(e) => {
                  setResourceId(e.target.value);
                  setStartsAt("");
                }}
              >
                <option value="">{labels.anyResource}</option>
                {catalog.resources
                  .filter((r) => service.resourceIds.includes(r.id))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </NativeSelect>
            </Field>
          </div>
          {service.description && (
            <p className="text-sm text-muted-foreground">{service.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {labels.timeZone}: {zone} ·{" "}
            {service.mode === "stay"
              ? `${labels.nights}: ${service.minNights}–${service.maxNights} · ${labels.checkoutTime}: ${service.checkoutTime}`
              : `${labels.duration}: ${service.durationMinutes}`}
          </p>
          <div className="grid gap-6 md:grid-cols-2">
            {service.mode === "stay" ? (
              <StayDatePicker
                arrival={date}
                departure={departureDate}
                minNights={service.minNights}
                labels={labels}
                locale={locale}
                onChange={(arrival, departure) => {
                  selectDate(arrival);
                  setDepartureDate(departure);
                }}
              />
            ) : (
              <div className={panelClass}>
                <DatePicker
                  date={date}
                  onChange={selectDate}
                  labels={labels}
                  locale={locale}
                  availability={availability}
                  monthAvailability={monthAvailability}
                />
              </div>
            )}
            <div className={cn(panelClass, "space-y-4")}>
              <ErrorNotice error={slots.error} labels={labels} />
              {slots.error ? (
                <IconButton label={labels.refresh} onClick={slots.reload}>
                  <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
                </IconButton>
              ) : !slots.value ? (
                <div aria-busy="true" className="space-y-4">
                  <LoadingBadge label={labels.loading} />
                  <LoadingSkeleton className="h-10 w-full" />
                  <LoadingSkeleton className="h-10 w-full" />
                </div>
              ) : (
                <SlotPicker
                  slots={slots.value}
                  selected={startsAt}
                  onChange={setStartsAt}
                  labels={labels}
                  locale={locale}
                  zone={zone}
                />
              )}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["name", "email", "phone"] as const).map((field) => (
              <Field key={field} label={labels[field]}>
                <input
                  className={fieldClass}
                  type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
                  required={field !== "phone"}
                  maxLength={field === "email" ? 254 : field === "name" ? 120 : 40}
                  autoComplete={field === "phone" ? "tel" : field}
                  value={customer[field]}
                  disabled={action.busy}
                  onChange={(e) => setCustomer({ ...customer, [field]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </>
      ) : (
        <div className={cn(panelClass, "space-y-3")}>
          <h2
            ref={reviewHeading}
            tabIndex={-1}
            className="text-xl font-semibold focus-visible:outline-2 focus-visible:outline-ring"
          >
            {service.name}
          </h2>
          <p>{resource?.name ?? labels.anyResource}</p>
          <p>
            {stay && `${labels.arrivalDate}: `}
            {formatDateTime(startsAt, locale, zone)} · {zone}
          </p>
          <p>
            {service.mode === "stay" ? (
              <>
                {labels.departureDate}:{" "}
                {selectedSlot && formatDateTime(selectedSlot.endsAt, locale, zone)} ·{" "}
                {labels.nights}: {stayNights(date, departureDate)}
              </>
            ) : (
              <>
                {labels.duration}: {service.durationMinutes}
              </>
            )}
          </p>
          <p>
            {customer.name} · {customer.email}
          </p>
        </div>
      )}
      {startsAt && (
        <p className="text-sm">
          {labels.cancellationDeadline}:{" "}
          {formatDateTime(addMinutes(startsAt, -service.cancellationMinutes), locale, zone)}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {service.approval === "manual" ? labels.approvalRequired : labels.automaticApproval}
      </p>
      <div className="flex flex-wrap gap-3">
        {reviewing && (
          <Button
            className="hover:bg-primary/5 hover:text-primary"
            disabled={action.busy}
            onClick={() => setReviewing(false)}
          >
            {labels.back}
          </Button>
        )}
        <Button
          variant="primary"
          type="submit"
          disabled={
            !startsAt ||
            action.busy ||
            (!reviewing && !slots.value?.some((s) => s.startsAt === startsAt))
          }
        >
          {action.busy ? labels.saving : reviewing || staff ? labels.book : labels.review}
        </Button>
      </div>
    </form>
  );
}

export interface ReservationManagePageProps {
  client: ReservationManagementClient;
  backHref?: string;
  linkComponent?: ComponentType<LinkProps>;
  locale?: string;
  labels?: Partial<ReservationLabels>;
  className?: string;
}

export function ReservationManagePage({
  client,
  backHref,
  linkComponent: HostLink = Link,
  locale = "en",
  labels: overrides,
  className,
}: ReservationManagePageProps) {
  const load = useCallback(() => client.get(), [client]);
  const data = useReservationLoad(load);
  const labels = getReservationLabels(overrides, data.value?.reservation.mode);
  const [dialog, setDialog] = useState<"cancel" | "move">();
  const action = useReservationAction(client);
  const optimistic = useOptimisticAction(data.value, client);
  const r = optimistic.value?.reservation;
  const availability = useCallback(
    (query: { date: string; resourceId?: string; departureDate?: string }) =>
      client.availability(query),
    [client],
  );
  const reschedule = (
    input: Parameters<ReservationManagementClient["reschedule"]>[0],
    slot: ReservationSlot,
  ) =>
    optimistic.run(
      (current) =>
        current && {
          ...current,
          reservation: previewReservationMove(
            current.reservation,
            input,
            slot,
            current.timeZone,
            current.resources.find((resource) => resource.id === input.resourceId)?.name ??
              labels.anyResource,
          ),
        },
      () => client.reschedule(input),
      (saved) => data.setValue((current) => ({ ...current, reservation: saved })),
    );
  return (
    <section className={cn(pageClass, "max-w-3xl", className)}>
      <PageBreadcrumb
        backLink={
          backHref && (
            <BreadcrumbLink linkComponent={HostLink} href={backHref}>
              {labels.back}
            </BreadcrumbLink>
          )
        }
      >
        <h1 className="font-serif text-3xl font-semibold">{labels.manage}</h1>
      </PageBreadcrumb>
      <ErrorNotice error={data.error ?? action.error} labels={labels} />
      {data.error ? (
        <IconButton label={labels.refresh} onClick={data.reload}>
          <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
        </IconButton>
      ) : !r ? (
        <div aria-busy="true" className={cn(panelClass, "space-y-5")}>
          <div className="flex justify-end">
            <LoadingBadge label={labels.loading} />
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              labels.service,
              labels.resource,
              labels.date,
              labels.time,
              labels.name,
              labels.email,
            ].map((label) => (
              <div key={label} className="space-y-2">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd>
                  <LoadingSkeleton className="h-5 w-40 max-w-full" />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <div className={cn(panelClass, "space-y-5")}>
          <ReservationSummary reservation={r} locale={locale} labels={labels} />
          {optimistic.value?.canChange ? (
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={optimistic.pending || action.busy}
                onClick={() => setDialog("move")}
              >
                {labels.reschedule}
              </Button>
              <Button
                variant="destructive"
                disabled={optimistic.pending || action.busy}
                onClick={() => setDialog("cancel")}
              >
                {labels.cancel}
              </Button>
            </div>
          ) : (
            (r.status === "pending" || r.status === "confirmed") && (
              <p className="text-sm text-muted-foreground">{labels.cutoff}</p>
            )
          )}
          {dialog === "cancel" && (
            <Modal
              closeLabel={labels.close}
              title={labels.cancel}
              description={labels.cancelConfirm}
              onClose={() => setDialog(undefined)}
              busy={action.busy}
            >
              <ErrorNotice error={action.error} labels={labels} />
              <div
                data-dialog-footer
                className="sticky bottom-0 z-10 -mx-6 flex flex-wrap gap-3 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
              >
                <Button disabled={action.busy} onClick={() => setDialog(undefined)}>
                  {labels.keep}
                </Button>
                <Button
                  variant="destructive"
                  disabled={action.busy}
                  onClick={() => {
                    void action.run(
                      async () => {
                        await optimistic.run(
                          (current) =>
                            current && {
                              ...current,
                              canChange: false,
                              reservation: { ...current.reservation, status: "cancelled" },
                            },
                          () => client.cancel(r.version),
                          (saved) => {
                            data.setValue((current) => ({
                              ...current,
                              reservation: saved,
                              canChange: false,
                            }));
                          },
                        );
                      },
                      () => {
                        setDialog(undefined);
                        data.reload();
                      },
                    );
                  }}
                >
                  {labels.cancel}
                </Button>
              </div>
            </Modal>
          )}
          {dialog === "move" && (
            <RescheduleDialog
              reservation={r}
              timeZone={data.value?.timeZone ?? r.timeZone}
              resources={data.value?.resources ?? []}
              labels={labels}
              locale={locale}
              availability={availability}
              onSave={reschedule}
              onClose={() => setDialog(undefined)}
              onSaved={() => {
                setDialog(undefined);
                data.reload();
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}

export function RescheduleDialog({
  reservation,
  timeZone,
  resources,
  labels,
  locale,
  availability,
  onSave,
  onSaved,
  onClose,
}: {
  reservation: Reservation;
  timeZone: string;
  resources: { id: string; name: string }[];
  labels: ReservationLabels;
  locale: string;
  availability: (query: {
    date: string;
    resourceId?: string;
    departureDate?: string;
  }) => Promise<ReservationSlot[]>;
  onSave: (
    input: Parameters<ReservationManagementClient["reschedule"]>[0],
    slot: ReservationSlot,
  ) => Promise<Reservation>;
  onSaved?: () => void;
  onClose: () => void;
}) {
  const [date, setDate] = useState(() => localDate(reservation.startsAt, timeZone));
  const stay = reservation.policy.mode === "stay";
  const [departureDate, setDepartureDate] = useState(() => localDate(reservation.endsAt, timeZone));
  const savedResourceId = resources.some((r) => r.id === reservation.resourceId)
    ? reservation.resourceId
    : "";
  const [resourceId, setResourceId] = useState(savedResourceId);
  const [startsAt, setStartsAt] = useState("");
  const load = useCallback(
    () =>
      availability({
        date,
        resourceId: resourceId || undefined,
        ...(stay ? { departureDate } : {}),
      }),
    [availability, date, resourceId, stay, departureDate],
  );
  const slots = useReservationLoad(load);
  const selectedSlot = slots.value?.find((slot) => slot.startsAt === startsAt);
  const pristine =
    selectedSlot?.startsAt === reservation.startsAt &&
    resourceId === savedResourceId &&
    (!stay || departureDate === localDate(reservation.endsAt, timeZone));
  const action = useReservationAction(availability);
  return (
    <Modal
      closeLabel={labels.close}
      title={labels.reschedule}
      description={
        reservation.policy.approval === "manual" ? labels.moveWarning : labels.automaticApproval
      }
      onClose={onClose}
      busy={action.busy}
    >
      <form
        onKeyDownCapture={submitFormOnShortcut}
        className="contents space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const slot = selectedSlot;
          if (!slot || pristine) return;
          void action.run(
            async () => {
              try {
                await onSave(
                  {
                    version: reservation.version,
                    startsAt,
                    ...(stay ? { departureDate } : {}),
                    resourceId: resourceId || undefined,
                  },
                  slot,
                );
              } catch (error) {
                if (action.isCurrent()) slots.reload();
                throw error;
              }
            },
            () => onSaved?.(),
          );
        }}
      >
        <fieldset disabled={action.busy} className="contents space-y-4">
          <ErrorNotice error={action.error ?? slots.error} labels={labels} />
          <Field label={labels.resource}>
            <NativeSelect
              value={resourceId}
              className={fieldClass}
              onChange={(e) => {
                setResourceId(e.target.value);
                setStartsAt("");
              }}
            >
              <option value="">{labels.anyResource}</option>
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {reservation.policy.mode === "stay" ? (
            <StayDatePicker
              arrival={date}
              departure={departureDate}
              minNights={reservation.policy.minNights}
              labels={labels}
              locale={locale}
              onChange={(arrival, departure) => {
                setDate(arrival);
                setDepartureDate(departure);
                setStartsAt("");
              }}
            />
          ) : (
            <Field label={labels.date}>
              <input
                className={fieldClass}
                required
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    setDate(e.target.value);
                    setStartsAt("");
                  }
                }}
              />
            </Field>
          )}
          <p className="text-sm text-muted-foreground">
            {timeZone}
            {reservation.policy.mode === "stay" &&
              ` · ${labels.checkoutTime}: ${reservation.policy.checkoutTime} · ${labels.nights}: ${stayNights(date, departureDate)}`}
          </p>
          {slots.value ? (
            <SlotPicker
              slots={slots.value}
              selected={startsAt}
              onChange={setStartsAt}
              locale={locale}
              labels={labels}
              zone={timeZone}
            />
          ) : (
            !slots.error && <LoadingBadge label={labels.loading} />
          )}
          {!!slots.error && (
            <IconButton label={labels.refresh} onClick={slots.reload}>
              <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
            </IconButton>
          )}
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap gap-3 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            <Button disabled={action.busy} onClick={onClose}>
              {labels.close}
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={action.busy || !selectedSlot || pristine}
            >
              {labels.saveMove}
            </Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
