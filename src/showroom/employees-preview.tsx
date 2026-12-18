"use client";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  useId,
  useState,
  useRef,
  type ComponentProps,
  type Dispatch,
  type SetStateAction,
} from "react";

import { createEmployeesAgentOperation } from "@/components/connectors/agents-employees/server";
import { NativeSelect } from "@/components/native-select";
import { AgentsError } from "@/components/plugins/agents/types";
import {
  EmployeeEditPage,
  EmployeePickerDialog,
  EmployeesPage,
  type Employee,
} from "@/components/plugins/employees";
import { employeeLabels, getEmployeeRoleLabel } from "@/components/plugins/employees/labels";
import {
  EMPLOYEE_SORT_FIELDS,
  employeeRoleSchema,
  employeeStatuses,
  sortEmployees,
  EMPLOYEE_PAGE_SIZE,
  createEmployeeSchema,
  updateEmployeeSchema,
  listEmployeesSchema,
} from "@/components/plugins/employees/schema";
import { TimeEntries } from "@/components/plugins/time-tracking/time-entries";
import { matchesTableSearch } from "@/components/table-search";
import { DirectoryStateControl } from "@/showroom/directory-state-control";
import { employeeLabelsFr } from "@/showroom/employees-labels";
import { previewImageUrl, previewPhotoLibrary, uploadPreviewPhoto } from "@/showroom/photo-library";
import { PluginWebMcp } from "@/showroom/plugin-webmcp";
import {
  ShowroomLink,
  useShowroomTableSort,
  useShowroomTablePage,
  useShowroomTableStatus,
} from "@/showroom/routing";
import { ShowroomPreview } from "@/showroom/showroom-preview";
import { useTimeEntriesPreview } from "@/showroom/time-tracking-data";

function EmployeeTimeTab({ employeeId, locale }: { employeeId: string; locale: string }) {
  const { entryList } = useTimeEntriesPreview(employeeId, "admin", locale);
  return (
    <div className="space-y-4">
      <TimeEntries key={employeeId + entryList.week} {...entryList} />
      <ShowroomLink
        className="text-sm text-primary underline"
        href={`/${locale}/time/tracking?role=admin&employee=${encodeURIComponent(employeeId)}`}
      >
        {locale === "fr" ? "Feuille de temps" : "Timesheet"}
      </ShowroomLink>
    </div>
  );
}

export function EmployeesPreview({
  locale,
  employeeId,
  activeTab,
}: {
  locale: string;
  employeeId?: string;
  activeTab: "about" | "time";
}) {
  const navigate = useNavigate();
  const query = useLocation({ select: (location) => location.searchStr });
  const labels = locale === "fr" ? employeeLabelsFr : employeeLabels;
  const directoryPath = `/${locale}/employees`;
  const directorySearch = new URLSearchParams(query);
  directorySearch.delete("tab");
  const directoryQuery = directorySearch.size ? `?${directorySearch}` : "";
  const backHref = directoryPath + directoryQuery;

  const selectId = `factory-showroom-employees-${useId()}`;
  const [employees, updateEmployees] = useState<Employee[]>([
    {
      id: "admin",
      name: "Alex Morgan",
      linkedinUrl: "https://www.linkedin.com/in/forge-demo-alex-morgan/",
      email: "alex@example.test",
      role: "admin",
      emailVerified: true,
      websitePublished: true,
    },
    {
      id: "user",
      name: "Sam Rivera",
      email: "sam@example.test",
      role: "user",
      emailVerified: false,
      websitePublished: false,
    },
  ]);
  const rows = useRef(employees);
  const setEmployees: Dispatch<SetStateAction<Employee[]>> = (change) => {
    const next = typeof change === "function" ? change(rows.current) : change;
    rows.current = next;
    updateEmployees(next);
  };
  const [state, setState] = useState("ready");
  const [related, setRelated] = useState(false);
  const [failDeletion, setFailDeletion] = useState(false);
  const [fail, setFail] = useState(false);
  const [failDelivery, setFailDelivery] = useState(false);
  const [role, setRole] = useState("admin");
  const statusFilter = useShowroomTableStatus("employees", employeeStatuses);
  const order = useShowroomTableSort("employees", EMPLOYEE_SORT_FIELDS);
  const { page, setPage, search, setSearch } = useShowroomTablePage("employees");
  const pickerSearch = useShowroomTablePage("employeePicker");
  const [pickedId, setPickedId] = useState<string>();
  const picked =
    state === "ready" ? employees.find((employee) => employee.id === pickedId) : undefined;
  const offset = (page - 1) * EMPLOYEE_PAGE_SIZE;
  const filteredEmployees = employees.filter(
    (employee) =>
      (!statusFilter.statusFilter ||
        Boolean(employee.banned) === (statusFilter.statusFilter === "disabled")) &&
      matchesTableSearch(
        search,
        employee.name,
        employee.email,
        getEmployeeRoleLabel(employee.role, labels),
      ),
  );
  async function beforeAction() {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (fail) throw new Error("Preview failure");
  }
  const onUploadPhoto: ComponentProps<typeof EmployeeEditPage>["onUploadPhoto"] = async (
    id,
    file,
  ) => {
    await beforeAction();
    const image = previewImageUrl(await uploadPreviewPhoto(file));
    setEmployees((rows) => rows.map((row) => (row.id === id ? { ...row, image } : row)));
  };
  const deletion: ComponentProps<typeof EmployeesPage>["deletion"] = related
    ? {
        preview: async (ids) => {
          await beforeAction();
          return {
            token: JSON.stringify(ids),
            groups: ids.flatMap((id) => [
              {
                id: `${id}:blogs`,
                label: "Blogs",
                items: [
                  {
                    id: "article",
                    title: "Make room for better ideas",
                    href: "/en/admin/blogs/b1000000-0000-4000-8000-000000000001",
                    status: "Published · EN, FR",
                  },
                ],
                choices: [
                  { id: "keep", label: "Keep articles and their author signature" },
                  { id: "reassign", label: "Reassign articles", requiresReplacement: true },
                  { id: "delete", label: "Delete articles" },
                ],
                replacements: employees
                  .filter((employee) => !ids.includes(employee.id))
                  .map(({ id, name }) => ({ id, name })),
              },
              {
                id: `${id}:pages`,
                label: "Pages (example host plugin)",
                items: [{ id: "page", title: "Studio introduction", status: "Draft" }],
                choices: [
                  { id: "keep", label: "Keep pages" },
                  { id: "delete", label: "Delete pages" },
                ],
              },
            ]),
          };
        },
        confirm: async (ids, token, decisions) => {
          await beforeAction();
          if (failDeletion) throw new Error("Related data changed");
          if (
            token !== JSON.stringify(ids) ||
            ids.includes("admin") ||
            ids.some((id) => !decisions[`${id}:blogs`] || !decisions[`${id}:pages`])
          )
            throw new Error("Reload the preview");
          setEmployees((rows) => rows.filter((row) => !ids.includes(row.id)));
        },
      }
    : undefined;
  const onCreate: ComponentProps<typeof EmployeesPage>["onCreate"] = async (values) => {
    await beforeAction();
    setEmployees((current) => [
      ...current,
      {
        ...values,
        id: crypto.randomUUID(),
        emailVerified: false,
        mustChangePassword: true,
        websitePublished: false,
      },
    ]);
    return { invitationSent: !failDelivery };
  };
  const onUpdate: ComponentProps<typeof EmployeeEditPage>["onUpdate"] = async (values) => {
    await beforeAction();
    setEmployees((current) =>
      current.map((employee) =>
        employee.id === values.id
          ? {
              ...employee,
              ...values,
              emailVerified: employee.email === values.email && employee.emailVerified,
            }
          : employee,
      ),
    );
  };
  const onSetWebsitePublished: ComponentProps<
    typeof EmployeesPage
  >["onSetWebsitePublished"] = async (id, published) => {
    await beforeAction();
    setEmployees((current) =>
      current.map((employee) =>
        employee.id === id ? { ...employee, websitePublished: published } : employee,
      ),
    );
  };
  const onDelete: ComponentProps<typeof EmployeesPage>["onDelete"] = async (id) => {
    await beforeAction();
    setEmployees((current) => current.filter((employee) => employee.id !== id));
  };
  const onSendVerification: ComponentProps<
    typeof EmployeesPage
  >["onSendVerification"] = async () => {
    await beforeAction();
    return { status: "sent" };
  };
  const get = (id: string) => {
    const row = rows.current.find((row) => row.id === id);
    if (!row) throw new AgentsError("NOT_FOUND");
    return structuredClone(row);
  };
  // The connector stores callbacks without calling the preview client during render.
  // eslint-disable-next-line react-hooks/refs
  const operation = createEmployeesAgentOperation<undefined>({
    authorize: async () => role === "admin",
    get: async (_context, id) => get(id),
    invitationURL: () => "https://example.test/invitation",
    callbackURL: () => "https://example.test/verified",
    deletion: related ? () => deletion! : undefined,
    uploadPhoto: (_context, id, file) => onUploadPhoto!(id, file),
    setWebsitePublished: (_context, id, value) => onSetWebsitePublished!(id, value),
    client: () => ({
      list: async (raw) => {
        const { offset } = listEmployeesSchema.parse(raw);
        return { users: rows.current.slice(offset, offset + 25), total: rows.current.length };
      },
      async create(raw) {
        const ids = new Set(rows.current.map((row) => row.id));
        const result = await onCreate!(createEmployeeSchema.parse(raw));
        const user = rows.current.find((row) => !ids.has(row.id));
        if (!user) throw new AgentsError("UNRESOLVED");
        return { user, invitationSent: result?.invitationSent ?? false };
      },
      async update(raw) {
        const input = updateEmployeeSchema.parse(raw);
        get(input.id);
        if (input.id === "admin" && input.role !== "admin") throw new AgentsError("FORBIDDEN");
        await onUpdate!(input);
        return get(input.id);
      },
      async remove(raw) {
        const id = (raw as { id: string }).id;
        get(id);
        if (id === "admin") throw new AgentsError("FORBIDDEN");
        await onDelete!(id);
        return { success: true };
      },
      setBan: async () => {
        throw new AgentsError("FORBIDDEN");
      },
      sendVerification: async (raw) => {
        const { id } = raw as { id: string };
        get(id);
        return onSendVerification!(id);
      },
    }),
  });
  return (
    <>
      <PluginWebMcp
        operations={[operation]}
        revision={`${role}:${related}`}
        context={{ plugin: "employees", search, offset }}
      />
      <ShowroomPreview
        controls={
          <>
            <label htmlFor={`${selectId}-role`} className="flex items-center gap-2 text-sm">
              Preview as
              <NativeSelect
                id={`${selectId}-role`}
                className="rounded border bg-background p-2"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                {employeeRoleSchema.options.map((role) => (
                  <option key={role} value={role}>
                    {getEmployeeRoleLabel(role, employeeLabels)}
                  </option>
                ))}
                <option value="">No role</option>
              </NativeSelect>
            </label>
            {role === "admin" && (
              <>
                <EmployeePickerDialog
                  employees={state === "ready" ? employees : []}
                  disabled={state === "loading" || state === "error"}
                  selectedEmployee={picked}
                  search={pickerSearch.search}
                  onSearchChange={pickerSearch.setSearch}
                  onSelect={setPickedId}
                  onClear={() => setPickedId(undefined)}
                  labels={
                    locale === "fr"
                      ? {
                          title: "Sélectionner un·e employé·e",
                          search: labels.search,
                          count: "{shown} sur {total} employé·e·s",
                          current: "Sélection : {name}",
                          none: "Aucune sélection",
                          unassigned: "Laisser ce champ vide",
                          noContact: "Aucune coordonnée",
                          empty: "Aucun résultat",
                          tryAgain: "Essayez un autre nom ou une autre adresse e-mail.",
                          close: labels.close,
                        }
                      : undefined
                  }
                />
                {picked && <output className="text-sm">{picked.name}</output>}
              </>
            )}
            <DirectoryStateControl value={state} onChange={setState} includeEmpty />
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={fail}
                onChange={(event) => setFail(event.target.checked)}
              />
              Simulate action failures
            </label>
            {!employeeId && (
              <>
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={related}
                    onChange={(event) => setRelated(event.target.checked)}
                  />
                  Review related plugin data
                </label>
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={failDeletion}
                    onChange={(event) => setFailDeletion(event.target.checked)}
                  />
                  Fail deletion confirmation
                </label>
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={failDelivery}
                    onChange={(event) => setFailDelivery(event.target.checked)}
                  />
                  Simulate invitation delivery failure
                </label>
              </>
            )}
          </>
        }
      >
        {role !== "admin" && (
          <output>The employees dashboard is available to administrators only.</output>
        )}
        {employeeId ? (
          <EmployeeEditPage
            labels={labels}
            employee={
              state === "empty" ? undefined : employees.find((row) => row.id === employeeId)
            }
            loading={state === "loading"}
            error={state === "error"}
            currentUserId="admin"
            currentUserRole={role}
            backHref={backHref}
            timeContent={<EmployeeTimeTab employeeId={employeeId} locale={locale} />}
            activeTab={activeTab}
            onTabChange={(tab) =>
              void navigate({
                to: ".",
                search: (previous) => ({ ...previous, tab: tab === "time" ? "time" : undefined }),
                resetScroll: false,
              })
            }
            linkComponent={ShowroomLink}
            onUpdate={onUpdate}
            onSaved={() => void navigate({ href: backHref, replace: true })}
            photoOptions={{ library: previewPhotoLibrary, locale }}
            onUploadPhoto={onUploadPhoto}
            onSetWebsitePublished={onSetWebsitePublished}
          />
        ) : (
          <EmployeesPage
            labels={labels}
            {...order}
            {...statusFilter}
            getEmployeeHref={(employee) =>
              `${directoryPath}/${encodeURIComponent(employee.id)}${directoryQuery}`
            }
            linkComponent={ShowroomLink}
            deletion={deletion}
            employees={
              state === "empty"
                ? []
                : sortEmployees(filteredEmployees, order.sort).slice(
                    offset,
                    offset + EMPLOYEE_PAGE_SIZE,
                  )
            }
            loading={state === "loading"}
            error={state === "error"}
            total={state === "empty" ? 0 : filteredEmployees.length}
            search={search}
            onSearchChange={setSearch}
            offset={offset}
            onOffsetChange={(next) => setPage(Math.floor(next / EMPLOYEE_PAGE_SIZE) + 1)}
            currentUserId="admin"
            currentUserRole={role}
            onCreate={onCreate}
            onSetWebsitePublished={onSetWebsitePublished}
            onDelete={onDelete}
            onSendVerification={onSendVerification}
          />
        )}
      </ShowroomPreview>
    </>
  );
}
