"use client";

import { Tabs } from "@base-ui/react/tabs";
import { useId, useState, type ComponentType, type ReactNode } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { BackLink } from "@/components/back-link";
import { buttonStyles, Button } from "@/components/buttons";
import type { LinkProps } from "@/components/link";
import { useLoadingActivity, LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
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
  employeeRoleSchema,
  getEmployeeRole,
  isEmployeeAdmin,
  updateEmployeeSchema,
  type Employee,
  type UpdateEmployee,
} from "@/components/plugins/employees/schema";
import { inputClass } from "@/components/plugins/employees/styles";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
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
  photoOptions?: Pick<EmployeePhotoFieldProps, "dimensions" | "labels" | "cropLabels">;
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
  const save = useMutationAction();
  const website = useOptimisticAction(employee);
  const pending = loading || save.pending || website.pending;
  const notify = useActionToast();
  useLoadingActivity(loading);
  return (
    <section
      aria-label={labels.editTitle}
      className={cn("mx-auto grid w-full max-w-7xl min-w-0 gap-6", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink linkComponent={linkComponent} href={backHref}>
          {labels.title}
        </BackLink>
        {loading ? (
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
        )}
      </div>
      {error ? (
        <ErrorBadge>{labels.error}</ErrorBadge>
      ) : !employee && !loading ? (
        <output>{labels.notFound}</output>
      ) : (
        <>
          {employee ? (
            <EmployeeProfileSummary
              employee={employee}
              labels={labels}
              photo={
                onUploadPhoto && {
                  ...photoOptions,
                  disabled: pending,
                  onUpload: (file) => onUploadPhoto(employee.id, file),
                }
              }
            />
          ) : (
            <header
              aria-busy="true"
              className="flex min-w-0 flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-2xl border border-border bg-card p-5 sm:p-6"
            >
              <div className="flex min-w-0 items-center gap-4">
                <LoadingSkeleton className="size-16 shrink-0 rounded-full" />
                <div className="space-y-2">
                  <LoadingSkeleton className="h-6 w-40 max-w-full" />
                  <LoadingSkeleton className="h-5 w-48 max-w-full" />
                </div>
              </div>
              <LoadingSkeleton className="h-5 w-20" />
            </header>
          )}
          <Tabs.Root
            defaultValue="about"
            value={activeTab}
            onValueChange={(value) => {
              if (value === "about" || value === "time") onTabChange?.(value);
            }}
            className="grid min-w-0 gap-5"
          >
            <Tabs.List aria-label={labels.sections} className="flex gap-1 border-b border-border">
              {(["about", "time"] as const).map((tab) => (
                <Tabs.Tab
                  key={tab}
                  value={tab}
                  className={cn(
                    buttonStyles("plain"),
                    "-mb-px min-h-11 border-b-2 border-transparent px-4 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-active:border-primary data-active:text-primary",
                  )}
                >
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
                  onKeyDownCapture={submitFormOnShortcut}
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (pending) return;
                    const data = new FormData(event.currentTarget);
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
                        defaultValue={
                          employee.role === "user" ? "user" : getEmployeeRole(employee.role)
                        }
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
                    <Button variant="primary" type="submit" disabled={pending}>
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
        </>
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
