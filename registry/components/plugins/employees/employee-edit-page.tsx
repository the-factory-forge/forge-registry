"use client";

import { useId, useState, type ComponentType, type ReactNode } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { Button } from "@/components/buttons";
import type { LinkProps } from "@/components/link";
import { useLoadingActivity, LoadingBadge } from "@/components/loading-indicator";
import { NativeSelect } from "@/components/native-select";
import { EmployeeFunctionField } from "@/components/plugins/employees/employee-function-field";
import type { EmployeePhotoFieldProps } from "@/components/plugins/employees/employee-photo-field";
import { EmployeeProfileSummary } from "@/components/plugins/employees/employee-profile-summary";
import { EmployeeWebsiteStatus } from "@/components/plugins/employees/employee-website-status";
import {
  employeeLabels,
  getEmployeeRoleLabel,
  type EmployeeLabels,
} from "@/components/plugins/employees/labels";
import {
  employeeFunctionSchema,
  employeeRoleSchema,
  getEmployeeRole,
  isEmployeeAdmin,
  updateEmployeeSchema,
  type Employee,
  type UpdateEmployee,
} from "@/components/plugins/employees/schema";
import { inputClass } from "@/components/plugins/employees/styles";
import { ErrorBadge } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { pluginPageClass } from "@/components/utils/table-styles";
import { useMutationAction, useOptimisticAction } from "@/components/utils/use-optimistic-action";

export interface EmployeeEditPageProps {
  employee?: Employee | null;
  currentUserId: string;
  currentUserRole: string | null | undefined;
  backHref: string;
  timeContent?: ReactNode;
  activeTab?: "about" | "time";
  onTabChange?: (tab: "about" | "time") => void;
  linkComponent?: ComponentType<LinkProps>;
  loading?: boolean;
  error?: boolean;
  onUpdate: (values: UpdateEmployee) => Promise<void>;
  onSaved?: () => void;
  onSetWebsitePublished?: (id: string, published: boolean) => Promise<void>;
  onUploadPhoto?: (id: string, file: File) => Promise<void>;
  photoOptions?: Pick<
    EmployeePhotoFieldProps,
    "dimensions" | "labels" | "cropLabels" | "library" | "libraryLabels" | "locale"
  >;
  labels?: Partial<EmployeeLabels>;
  className?: string;
}

function EmployeeEditor({
  employee,
  currentUserId,
  onUpdate,
  onSaved,
  onSetWebsitePublished,
  onUploadPhoto,
  photoOptions,
  labels: overrides,
  backHref,
  timeContent,
  activeTab,
  onTabChange,
  linkComponent,
  loading = false,
  error,
  className,
}: EmployeeEditPageProps) {
  const labels = { ...employeeLabels, ...overrides };
  const id = `factory-employee-edit-${useId()}`;
  const isSelf = employee?.id === currentUserId;
  const role = employee?.role === "user" ? "user" : getEmployeeRole(employee?.role);
  const employeeFunction = employeeFunctionSchema.safeParse(employee?.employeeFunction);
  const [draft, setDraft] = useState<FormData | null>(null);
  function hasChanges(data: FormData) {
    return (
      data.get("name") !== employee?.name ||
      data.get("email") !== employee?.email ||
      (!isSelf && data.get("role") !== role) ||
      data.get("employeeFunction") !== (employeeFunction.data ?? "")
    );
  }
  const save = useMutationAction();
  const website = useOptimisticAction(employee);
  const pending = loading || save.pending || website.pending;
  const notify = useActionToast();
  useLoadingActivity(loading);
  return (
    <section aria-label={labels.editTitle} className={cn(pluginPageClass, "grid gap-6", className)}>
      <EmployeeProfileSummary
        employee={error ? null : employee}
        labels={labels}
        loading={loading && !error}
        breadcrumb={{
          homeLabel: labels.title,
          homeHref: backHref,
          label: labels.title,
          items: [{ label: (!error && employee?.name) || labels.editTitle, href: "" }],
          linkComponent,
        }}
        photo={
          employee && onUploadPhoto
            ? {
                ...photoOptions,
                disabled: pending,
                onUpload: (file) => onUploadPhoto(employee.id, file),
              }
            : undefined
        }
        actions={
          loading ? (
            <LoadingBadge label={labels.loading} />
          ) : (
            !error &&
            employee &&
            website.value?.websitePublished !== undefined && (
              <div className="ms-auto grid min-w-0 justify-items-end gap-1 text-end">
                <EmployeeWebsiteStatus
                  published={website.value.websitePublished}
                  labels={labels}
                  toggleLabel={labels.website}
                  disabled={pending}
                  onPressedChange={
                    onSetWebsitePublished &&
                    ((next) => {
                      void website
                        .run(
                          () => ({ ...employee, websitePublished: next }),
                          () => onSetWebsitePublished(employee.id, next),
                          () => notify(labels.websiteUpdated),
                        )
                        .catch(() => {
                          /* The mutation exposes the error below. */
                        });
                    })
                  }
                />
                {website.error && <ErrorBadge>{labels.websiteError}</ErrorBadge>}
              </div>
            )
          )
        }
      />
      {error ? (
        <ErrorBadge>{labels.error}</ErrorBadge>
      ) : !employee && !loading ? (
        <output>{labels.notFound}</output>
      ) : (
        <Tabs.Root
          defaultValue="about"
          value={activeTab}
          onValueChange={(value) => {
            if (value === "about" || value === "time") onTabChange?.(value);
          }}
          className="grid min-w-0 gap-5"
        >
          <Tabs.List aria-label={labels.sections}>
            {(["about", "time"] as const).map((tab) => (
              <Tabs.Tab key={tab} value={tab}>
                {labels[tab]}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value="about" keepMounted className="min-w-0 data-hidden:hidden">
            {!employee ? (
              <section
                aria-busy="true"
                className="grid min-w-0 gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6"
              >
                <h2 className="text-base font-semibold">{labels.details}</h2>
                <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  {(["name", "email", "role", "employeeFunction"] as const).map((field) => (
                    <div key={field} className="grid gap-2">
                      <label htmlFor={`${id}-loading-${field}`}>
                        {labels[field]}
                        {(field === "name" || field === "email") && (
                          <span aria-hidden="true"> *</span>
                        )}
                      </label>
                      <input
                        id={`${id}-loading-${field}`}
                        className={inputClass}
                        disabled
                        value=""
                        readOnly
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Button variant="primary" disabled>
                    {labels.saveChanges}
                  </Button>
                </div>
              </section>
            ) : (
              <form
                className="grid min-w-0 gap-5 rounded-2xl border border-border bg-card p-5 text-card-foreground sm:p-6"
                onChange={(event) => setDraft(new FormData(event.currentTarget))}
                onKeyDownCapture={submitFormOnShortcut}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (pending) return;
                  const data = new FormData(event.currentTarget);
                  if (!hasChanges(data)) return;
                  void save.run(
                    () =>
                      onUpdate(
                        updateEmployeeSchema.parse({
                          ...Object.fromEntries(data),
                          id: employee.id,
                          role: isSelf ? "admin" : data.get("role"),
                          employeeFunction:
                            data.get("employeeFunction") ||
                            (employee.employeeFunction ? null : undefined),
                        }),
                      ),
                    () => {
                      setDraft(null);
                      notify(labels.updated);
                      onSaved?.();
                    },
                  );
                }}
              >
                <h2 className="text-base font-semibold">{labels.details}</h2>
                <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label htmlFor={`${id}-name`}>
                      {labels.name} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      className={inputClass}
                      id={`${id}-name`}
                      name="name"
                      defaultValue={employee.name}
                      maxLength={200}
                      required
                      readOnly={pending}
                    />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor={`${id}-email`}>
                      {labels.email} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      className={inputClass}
                      id={`${id}-email`}
                      name="email"
                      type="email"
                      defaultValue={employee.email}
                      required
                      readOnly={pending}
                    />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor={`${id}-role`}>{labels.role}</label>
                    <NativeSelect
                      id={`${id}-role`}
                      name="role"
                      defaultValue={role}
                      disabled={pending || isSelf}
                      className={inputClass}
                    >
                      {employeeRoleSchema.options.map((role) => {
                        const value =
                          role === "employee" && employee.role === "user" ? "user" : role;
                        return (
                          <option key={value} value={value}>
                            {getEmployeeRoleLabel(value, labels)}
                          </option>
                        );
                      })}
                    </NativeSelect>
                  </div>
                  <EmployeeFunctionField
                    id={`${id}-function`}
                    value={employee.employeeFunction}
                    disabled={pending}
                    labels={labels}
                  />
                </div>
                {save.error && <ErrorBadge>{labels.editError}</ErrorBadge>}
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={pending || !draft || !hasChanges(draft)}
                  >
                    {save.pending ? labels.saving : labels.saveChanges}
                  </Button>
                </div>
              </form>
            )}
          </Tabs.Panel>
          <Tabs.Panel
            value="time"
            className="min-h-12 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
          >
            {timeContent}
          </Tabs.Panel>
        </Tabs.Root>
      )}
    </section>
  );
}

export function EmployeeEditPage(props: EmployeeEditPageProps) {
  const [tab, setTab] = useState<"about" | "time">("about");
  if (!isEmployeeAdmin(props.currentUserRole)) return null;
  return (
    <ActionToastProvider>
      <EmployeeEditor
        key={JSON.stringify([props.currentUserId, props.employee?.id])}
        {...props}
        activeTab={props.activeTab ?? tab}
        onTabChange={(value) => {
          setTab(value);
          props.onTabChange?.(value);
        }}
      />
    </ActionToastProvider>
  );
}
