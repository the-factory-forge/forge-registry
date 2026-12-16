"use client";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/buttons";
import {
  TimeField,
  TimeSummary,
  fieldStyle,
  panelStyle,
  headingStyle,
  workspaceStyle,
} from "@/components/plugins/time-tracking/fields";
import {
  vacationBalance,
  vacationInput,
  type LeaveYear,
  type VacationInput,
  type VacationRequest,
} from "@/components/plugins/time-tracking/leave/model";
import { ErrorBadge } from "@/components/status";
import { statusBadgeClass } from "@/components/status-toggle";
import { Tabs } from "@/components/tabs";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

const english = {
  title: "Vacations",
  sections: "Time and leave",
  overview: "Overview",
  taken: "Days taken",
  remaining: "Days remaining",
  unset: "Not set",
  dates: "Public holidays",
  none: "None",
  requests: "Vacation requests",
  emptyRequests: "No vacation requests for this year.",
  emptyPending: "No requests awaiting approval.",
  emptyHolidays: "No public holidays for this year.",
  from: "First day",
  through: "Last day",
  days: "Vacation days",
  request: "Request vacation",
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  review: "Pending requests",
  approve: "Approve",
  decline: "Decline",
  allowance: "Annual vacation allowance in days",
  save: "Save allowance",
  date: "Holiday date",
  name: "Holiday name",
  add: "Save holiday",
  remove: "Remove",
  confirm: "Confirm removal",
  cancel: "Cancel",
  invalid: "Choose dates within the displayed year and a day count within that period.",
  error: "Could not save. Refresh and try again.",
};
export type LeaveTab = "overview" | "public-holidays";
export interface EmployeeLeaveProps {
  children?: ReactNode;
  activeTab?: LeaveTab;
  onTabChange?: (tab: LeaveTab) => void;
  year: number;
  locale?: string;
  today: string;
  data: LeaveYear;
  labels?: Partial<typeof english>;
  employees?: readonly { id: string; name: string }[];
  pending?: readonly VacationRequest[];
  onRequest?: (value: VacationInput) => Promise<void>;
  onReview?: (id: string, status: "approved" | "declined") => Promise<void>;
  onAllowance?: (days: number) => Promise<void>;
  onHoliday?: (date: string, name: string | null) => Promise<void>;
}
export function EmployeeLeave(props: EmployeeLeaveProps) {
  const { activeTab, onTabChange } = props;
  const l = { ...english, ...props.labels };
  return (
    <Tabs.Root
      defaultValue="overview"
      value={activeTab}
      onValueChange={(tab) => {
        if (tab === "overview" || tab === "public-holidays") onTabChange?.(tab);
      }}
      className="grid min-w-0 gap-5"
    >
      <Tabs.List aria-label={l.sections}>
        {(["overview", "public-holidays"] as const).map((tab) => (
          <Tabs.Tab key={tab} value={tab}>
            {tab === "overview" ? l.overview : l.dates}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      <Tabs.Panel value="overview" keepMounted className="min-w-0 data-hidden:hidden">
        <EmployeeVacation {...props} />
      </Tabs.Panel>
      <Tabs.Panel value="public-holidays" keepMounted className="min-w-0 data-hidden:hidden">
        <PublicHolidays
          year={props.year}
          locale={props.locale}
          holidays={props.data.holidays}
          onHoliday={props.onHoliday}
          labels={props.labels}
        />
      </Tabs.Panel>
    </Tabs.Root>
  );
}

function dateInput(year: number, name: string) {
  return (
    <input
      className={fieldStyle}
      required
      type="date"
      name={name}
      min={year + "-01-01"}
      max={year + "-12-31"}
    />
  );
}

const requestStatusStyle = {
  approved: "bg-status-success text-status-success-foreground",
  declined: "bg-status-canceled text-status-canceled-foreground",
  pending: "bg-status-pending text-status-pending-foreground",
} satisfies Record<VacationRequest["status"], string>;

export function EmployeeVacation({
  children,
  year,
  today,
  locale,
  data,
  employees,
  pending,
  onRequest,
  onReview,
  onAllowance,
  labels,
}: EmployeeLeaveProps) {
  const l = { ...english, ...labels };
  const Heading = children ? "h2" : "h1";
  const ReviewHeading = children ? "h3" : "h2";
  const balance = vacationBalance(data, today);
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const number = new Intl.NumberFormat(locale);
  const days = new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "long" });
  const period = (r: VacationRequest) => dates.formatRange(new Date(r.from), new Date(r.through));
  const action = useMutationAction(year);
  const [invalid, setInvalid] = useState(false);
  const allowanceScope = year + ":" + data.allowance;
  const [allowanceDraft, setAllowanceDraft] = useState<{ scope: string; days: string }>();
  const allowanceChanged =
    allowanceDraft?.scope === allowanceScope &&
    allowanceDraft.days !== "" &&
    Number(allowanceDraft.days) !== data.allowance;
  return (
    <section className={workspaceStyle}>
      {children}
      <div className={panelStyle}>
        <Heading className={headingStyle}>
          {l.title} <span className="font-normal text-muted-foreground">· {year}</span>
        </Heading>
        <TimeSummary
          items={[
            [l.remaining, balance.remaining === null ? l.unset : number.format(balance.remaining)],
            [l.taken, number.format(balance.taken)],
          ]}
        />
      </div>
      <section className={panelStyle}>
        <ReviewHeading className={headingStyle}>{l.requests}</ReviewHeading>
        {onRequest && (
          <form
            onChange={() => setInvalid(false)}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                f = new FormData(form);
              const input = vacationInput.safeParse({
                from: f.get("from"),
                through: f.get("through"),
                days: Number(f.get("days")),
              });
              if (!input.success) {
                setInvalid(true);
                return;
              }
              void action.run(
                () => onRequest(input.data),
                () => form.reset(),
              );
            }}
          >
            <fieldset
              disabled={action.pending}
              className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(7rem,0.65fr)_auto]"
            >
              <TimeField name={l.from} required>
                {dateInput(year, "from")}
              </TimeField>
              <TimeField name={l.through} required>
                {dateInput(year, "through")}
              </TimeField>
              <TimeField name={l.days} required>
                <input
                  className={fieldStyle}
                  name="days"
                  type="number"
                  min="0.01"
                  max="366"
                  step="0.01"
                  required
                />
              </TimeField>
              <Button
                type="submit"
                variant="primary"
                className="self-end justify-self-start md:min-h-10"
              >
                {l.request}
              </Button>
            </fieldset>
            {invalid && (
              <p role="alert" className="text-destructive">
                {l.invalid}
              </p>
            )}
          </form>
        )}
        {data.requests.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {data.requests.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm last:pb-0"
              >
                <span className="min-w-0 grow font-medium">{period(r)}</span>
                <span className="text-muted-foreground tabular-nums">{days.format(r.days)}</span>
                <span
                  className={
                    statusBadgeClass +
                    " before:size-1.5 before:rounded-full before:bg-current " +
                    requestStatusStyle[r.status]
                  }
                >
                  {l[r.status]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-border pt-4 text-sm text-muted-foreground">
            {labels?.emptyRequests ?? labels?.none ?? l.emptyRequests}
          </p>
        )}
      </section>
      {onReview && (
        <section className={panelStyle}>
          <ReviewHeading className={headingStyle}>{l.review}</ReviewHeading>
          {pending?.length ? (
            <ul className="divide-y divide-border border-t border-border">
              {pending.map((r) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0"
                  key={r.id}
                >
                  <div className="min-w-0 text-sm">
                    <div className="font-medium wrap-anywhere">
                      {employees?.find((e) => e.id === r.employeeId)?.name ?? r.employeeId}
                    </div>
                    <div className="mt-1 text-muted-foreground">
                      {period(r)} · {days.format(r.days)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      disabled={action.pending}
                      onClick={() => void action.run(() => onReview(r.id, "approved"))}
                    >
                      {l.approve}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={action.pending}
                      onClick={() => void action.run(() => onReview(r.id, "declined"))}
                    >
                      {l.decline}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {labels?.emptyPending ?? labels?.none ?? l.emptyPending}
            </p>
          )}
        </section>
      )}
      {onAllowance && (
        <form
          key={allowanceScope}
          className={panelStyle}
          onSubmit={(e) => {
            e.preventDefault();
            if (!allowanceChanged) return;
            const days = Number(new FormData(e.currentTarget).get("days"));
            void action.run(
              () => onAllowance(days),
              () => setAllowanceDraft(undefined),
            );
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <TimeField name={l.allowance} required>
              <input
                name="days"
                required
                type="number"
                min="0"
                max="366"
                step="0.01"
                className={fieldStyle}
                defaultValue={data.allowance ?? ""}
                onChange={(event) =>
                  setAllowanceDraft({ scope: allowanceScope, days: event.target.value })
                }
              />
            </TimeField>
            <Button type="submit" disabled={action.pending || !allowanceChanged}>
              {l.save}
            </Button>
          </div>
        </form>
      )}
      {!!action.error && <ErrorBadge>{l.error}</ErrorBadge>}
    </section>
  );
}

export function PublicHolidays({
  year,
  locale,
  holidays,
  onHoliday,
  labels,
}: Pick<EmployeeLeaveProps, "year" | "locale" | "onHoliday" | "labels"> & {
  holidays: LeaveYear["holidays"];
}) {
  const l = { ...english, ...labels };
  const action = useMutationAction(year);
  const dateLabel = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const [remove, setRemove] = useState<string | null>(null);
  return (
    <section className={panelStyle} aria-label={l.dates}>
      <h1 className={headingStyle}>
        {l.dates} <span className="font-normal text-muted-foreground">· {year}</span>
      </h1>
      {holidays.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {holidays.map((h) => (
            <li
              key={h.date}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm last:pb-0"
            >
              <div className="min-w-0">
                <span className="block font-medium wrap-anywhere">{h.name}</span>
                <time className="text-muted-foreground" dateTime={h.date}>
                  {dateLabel.format(new Date(h.date))}
                </time>
              </div>
              {onHoliday && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="destructive"
                    disabled={action.pending}
                    onClick={() => {
                      if (remove === h.date)
                        void action.run(
                          () => onHoliday(h.date, null),
                          () => setRemove(null),
                        );
                      else setRemove(h.date);
                    }}
                  >
                    {remove === h.date ? l.confirm : l.remove}
                  </Button>
                  {remove === h.date && <Button onClick={() => setRemove(null)}>{l.cancel}</Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {labels?.emptyHolidays ?? labels?.none ?? l.emptyHolidays}
        </p>
      )}
      {onHoliday && (
        <form
          className="grid items-end gap-3 border-t border-border pt-4 sm:grid-cols-[minmax(9rem,13rem)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            void action.run(
              () => onHoliday(f.get("date") as string, f.get("name") as string),
              () => form.reset(),
            );
          }}
        >
          <TimeField name={l.date} required>
            {dateInput(year, "date")}
          </TimeField>
          <TimeField name={l.name} required>
            <input name="name" required maxLength={150} className={fieldStyle} />
          </TimeField>
          <Button
            type="submit"
            variant="primary"
            className="justify-self-start"
            disabled={action.pending}
          >
            {l.add}
          </Button>
        </form>
      )}
      {!!action.error && <ErrorBadge>{l.error}</ErrorBadge>}
    </section>
  );
}
