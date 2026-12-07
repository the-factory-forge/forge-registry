import { Link } from "@tanstack/react-router";
import { Activity } from "react";

import type { LinkProps } from "@/components/link";
import { NativeSelect } from "@/components/native-select";
import { TimeTracking, TeamTimeDashboard } from "@/components/plugins/time-tracking";
import { summarizeTeamTime } from "@/components/plugins/time-tracking/dashboard-model";
import { fieldStyle } from "@/components/plugins/time-tracking/fields";
import { timeLabels } from "@/components/plugins/time-tracking/labels";
import { EmployeeVacation, PublicHolidays } from "@/components/plugins/time-tracking/leave";
import { vacationInput } from "@/components/plugins/time-tracking/leave/model";
import {
  entryVersion,
  minimumEntryDuration,
  type EntryDetails,
} from "@/components/plugins/time-tracking/model";
import { useRunningClock } from "@/components/plugins/time-tracking/time-entries";
import { TrackerBar } from "@/components/plugins/time-tracking/tracker-bar";
import { ErrorBadge } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { CategoryError } from "@/components/utils/named-category";
import { useMutationAction } from "@/components/utils/use-optimistic-action";
import { categoryHref, ShowroomLink } from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { timeSections, type PreviewRole, type TimeSection } from "@/showroom/time-routing";
import { useTimeEntriesPreview, changeTimeData as change } from "@/showroom/time-tracking-data";
import { dashboardFr, leaveFr } from "@/showroom/time-tracking-labels";

const staff = [
  { id: "user", name: "Sam Rivera" },
  { id: "admin", name: "Alex Morgan" },
  { id: "manager", name: "Jordan Lee" },
];
function TimeSectionLink({ href, ...props }: LinkProps) {
  return (
    <Link
      {...props}
      to={href}
      search={(previous) => previous}
      hash
      resetScroll={false}
      activeOptions={{ exact: true }}
    />
  );
}

export function TimePreview({
  date,
  role,
  employeeId,
  locale,
  section,
  onWeek,
  onRole,
}: {
  date?: string;
  role: PreviewRole;
  employeeId?: string;
  locale: string;
  section: TimeSection;
  onWeek: (v: string) => void;
  onRole: (v: PreviewRole) => void;
}) {
  const viewerId = role === "employee" ? "user" : role;
  const id = role === "admin" && section !== "dashboard" ? (employeeId ?? viewerId) : viewerId;
  const canLog = id === viewerId;
  const { data, today, running, entryList } = useTimeEntriesPreview(id, viewerId, locale, date);
  const { entries, week, ...entryOptions } = entryList;
  const year = Number(week.slice(0, 4));
  const targets = data.targets
    .filter((t) => t.employeeId === id)
    .sort((a, b) => b.week.localeCompare(a.week));
  const normalTarget = targets.find((t) => !t.single && t.week <= week)?.minutes ?? 2400;
  const target = targets.find((t) => t.single && t.week === week)?.minutes ?? normalTarget;
  const isFrench = locale === "fr";
  const titles = isFrench
    ? {
        dashboard: "Tableau de bord",
        tracking: "Suivi du temps",
        vacations: "Vacances",
        "public-holidays": "Jours fériés",
      }
    : {
        dashboard: "Dashboard",
        tracking: "Tracking",
        vacations: "Vacations",
        "public-holidays": "Public holidays",
      };
  const holidays = data.holidays
    .filter((h) => h.date.startsWith(year + "-"))
    .sort((a, b) => a.date.localeCompare(b.date));
  const allowanceKey = id + "/" + year;
  return (
    <ShowroomPreview
      navigation={
        <ShowroomLink href={categoryHref(locale)}>
          {isFrench ? "Catégories" : "Categories"}
        </ShowroomLink>
      }
      controls={
        <label htmlFor="factory-time-preview-role" className="block text-sm font-medium">
          Preview role
          <NativeSelect
            id="factory-time-preview-role"
            className={fieldStyle}
            value={role}
            onChange={(e) => onRole(e.target.value as PreviewRole)}
          >
            <option value="employee">Employee</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </NativeSelect>
        </label>
      }
    >
      {canLog && <PreviewTimer key={id} employeeId={id} running={running} entryList={entryList} />}
      <Tabs
        label={isFrench ? "Temps" : "Time"}
        value={section}
        linkComponent={TimeSectionLink}
        className="mb-4 @max-[32rem]/showroom:grid @max-[32rem]/showroom:grid-cols-2 @min-[32rem]/showroom:mb-6"
        items={timeSections.map((value) => ({
          value,
          label: titles[value],
          href: `/${locale}/time/${value}`,
        }))}
      />
      {section === "dashboard" && (
        <PreviewDashboard
          key={viewerId}
          viewerId={viewerId}
          entries={data.entries}
          entryList={entryList}
          running={running}
        />
      )}
      <Activity mode={section === "tracking" ? "visible" : "hidden"}>
        <TimeTracking
          key={id + role + week}
          {...entryOptions}
          week={week}
          onWeekChange={onWeek}
          sheet={{
            entries,
            running,
            target,
            normalTarget,
          }}
          onTarget={
            role === "admin"
              ? async (single, minutes) =>
                  change((d) => {
                    d.targets = d.targets.filter(
                      (t) => !(t.employeeId === id && t.week === week && t.single === single),
                    );
                    d.targets.push({ employeeId: id, week, single, minutes });
                  })
              : undefined
          }
        />
      </Activity>
      <Activity mode={section === "vacations" ? "visible" : "hidden"}>
        <EmployeeVacation
          key={id + role + week}
          locale={locale}
          labels={locale === "fr" ? leaveFr : undefined}
          year={year}
          today={today}
          employees={staff}
          data={{
            allowance: data.allowances[allowanceKey] ?? 20,
            requests: data.requests.filter(
              (r) => r.employeeId === id && r.from.startsWith(year + "-"),
            ),
            holidays,
          }}
          onRequest={
            canLog
              ? async (input) =>
                  change((d) => {
                    d.requests.push({
                      ...vacationInput.parse(input),
                      id: crypto.randomUUID(),
                      employeeId: id,
                      status: "pending",
                    });
                  })
              : undefined
          }
          pending={
            role === "manager" ? data.requests.filter((r) => r.status === "pending") : undefined
          }
          onReview={
            role === "manager"
              ? async (requestId, status) =>
                  change((d) => {
                    const row = d.requests.find(
                      (r) => r.id === requestId && r.status === "pending",
                    );
                    if (!row) throw new Error("STALE_REQUEST");
                    row.status = status;
                  })
              : undefined
          }
          onAllowance={
            role === "admin"
              ? async (days) =>
                  change((d) => {
                    d.allowances[allowanceKey] = days;
                  })
              : undefined
          }
        />
      </Activity>
      {section === "public-holidays" && (
        <PublicHolidays
          key={year + role}
          year={year}
          holidays={holidays}
          locale={locale}
          labels={isFrench ? leaveFr : undefined}
          onHoliday={
            role === "admin"
              ? async (date, name) =>
                  change((d) => {
                    d.holidays = d.holidays.filter((h) => h.date !== date);
                    if (name) d.holidays.push({ date, name });
                  })
              : undefined
          }
        />
      )}
    </ShowroomPreview>
  );
}

function PreviewTimer({
  employeeId,
  running,
  entryList,
}: Pick<ReturnType<typeof useTimeEntriesPreview>, "running" | "entryList"> & {
  employeeId: string;
}) {
  const action = useMutationAction(employeeId);
  const now = useRunningClock(entryList.entries, !!running);
  const labels = { ...timeLabels, ...entryList.labels };
  return (
    <div className="mb-4 min-w-0 space-y-2 sm:mb-6 @max-[25rem]/showroom:clear-both">
      <TrackerBar
        key={running?.id ?? "idle"}
        running={running}
        projects={entryList.projects}
        categories={entryList.categories}
        now={now}
        labels={labels}
        pending={action.pending}
        onTimer={async (projectId, expected, details) => {
          await action.run(async () => previewTimer(employeeId, projectId, expected, details));
        }}
      />
      {!!action.error && <ErrorBadge>{labels.error}</ErrorBadge>}
    </div>
  );
}

function previewTimer(
  employeeId: string,
  projectId: string | null,
  expected: string | null,
  details?: EntryDetails,
) {
  return change((d) => {
    if (details?.categoryId && !d.categories.some((c) => c.id === details.categoryId))
      throw new CategoryError("INVALID");
    const old = d.entries.find((e) => e.employeeId === employeeId && e.end === null);
    if ((old ? entryVersion(old) : null) !== expected) throw new Error("STALE_ENTRY");
    const now = Date.now();
    if (old) {
      if (now < old.start) throw new Error("INVALID_TIME");
      if (now - old.start < minimumEntryDuration)
        d.entries = d.entries.filter((e) => e.id !== old.id);
      else {
        old.end = now;
        if (!projectId) Object.assign(old, details);
      }
    }
    if (projectId)
      d.entries.push({
        id: crypto.randomUUID(),
        employeeId,
        projectId,
        ...details,
        start: now,
        end: null,
      });
  });
}

function PreviewDashboard({
  viewerId,
  entries,
  entryList,
  running,
}: Pick<ReturnType<typeof useTimeEntriesPreview>, "entryList" | "running"> & {
  viewerId: string;
  entries: ReturnType<typeof useTimeEntriesPreview>["data"]["entries"];
}) {
  const now = useRunningClock(
    entries,
    entries.some((e) => e.end === null),
  );
  const { projects, zone, locale } = entryList;
  const data = summarizeTeamTime(entries, entries, { employees: staff, projects }, zone, now);
  return (
    <TeamTimeDashboard
      data={data}
      locale={locale}
      zone={zone}
      running={running}
      labels={locale === "fr" ? dashboardFr : undefined}
      trackableProjectIds={projects.map((p) => p.id)}
      onStart={async (projectId, taskName, expected) => {
        const project = projects.find((p) => p.id === projectId);
        if (!project) throw new Error("FORBIDDEN");
        previewTimer(viewerId, projectId, expected, { taskName, billable: project.allowBillable });
      }}
    />
  );
}
