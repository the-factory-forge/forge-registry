"use client";
import { Dialog } from "@base-ui/react/dialog";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { NativeSelect } from "@/components/native-select";
import { EmployeeFunctionField } from "@/components/plugins/employees/employee-function-field";
import {
  employeeLabels,
  getEmployeeRoleLabel,
  type EmployeeLabels,
} from "@/components/plugins/employees/labels";
import {
  createEmployeeSchema,
  employeeRoleSchema,
  isEmployeeAdmin,
  type CreateEmployee,
  type InvitationResult,
} from "@/components/plugins/employees/schema";
import {
  dialogClass,
  inputClass,
  outlineButtonClass,
  primaryButtonClass,
} from "@/components/plugins/employees/styles";
import { cn } from "@/components/utils/cn";
import { submitDialogOnShortcut } from "@/components/utils/dialog-submit";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export interface EmployeeCreateDialogProps {
  /** Role from the host's authenticated session. Missing or non-admin roles render nothing. */
  currentUserRole: string | null | undefined;
  onCreate: (values: CreateEmployee) => Promise<InvitationResult>;
  labels?: Partial<EmployeeLabels>;
  className?: string;
  disabled?: boolean;
}

export function EmployeeCreateDialog({
  currentUserRole,
  onCreate,
  labels: overrides,
  className,
  disabled = false,
}: EmployeeCreateDialogProps) {
  const labels = { ...employeeLabels, ...overrides };
  const id = `factory-employee-create-${useId()}`;
  const [open, setOpen] = useState(false);
  const mutation = useMutationAction(currentUserRole);
  const pending = mutation.pending;
  const [failed, setFailed] = useState(false);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  if (!isEmployeeAdmin(currentUserRole)) return null;

  async function submit(form: HTMLFormElement) {
    if (pending) return;
    const data = new FormData(form);
    setFailed(false);
    const accepted = await mutation.run(
      async () =>
        onCreate(
          createEmployeeSchema.parse({
            ...Object.fromEntries(data),
            employeeFunction: data.get("employeeFunction") || undefined,
          }),
        ),
      (result) => {
        form.reset();
        setDeliveryFailed(!result.invitationSent);
        if (result.invitationSent) setOpen(false);
      },
    );
    if (!accepted && mutation.isCurrent()) setFailed(true);
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setFailed(false);
        setDeliveryFailed(false);
        setOpen(next);
      }}
    >
      <Dialog.Trigger className={cn(primaryButtonClass, className)} disabled={disabled}>
        <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
        {labels.add}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup className={dialogClass} onKeyDownCapture={submitDialogOnShortcut}>
          <div
            data-dialog-header
            className="sticky top-0 z-20 -mx-6 space-y-2 bg-background px-6 pt-5 pb-0 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80"
          >
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
                {labels.addTitle ?? labels.add}
              </Dialog.Title>
              <DialogCloseButton label={labels.close} disabled={pending} />
            </div>
            <Dialog.Description className="text-sm text-muted-foreground">
              {labels.instructions}
            </Dialog.Description>
          </div>
          {deliveryFailed ? (
            <div className="contents space-y-4">
              <p role="alert">{labels.invitationFailed}</p>
              <div
                data-dialog-footer
                className="sticky bottom-0 z-10 -mx-6 flex justify-end bg-background px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80"
              >
                <Dialog.Close className={outlineButtonClass}>{labels.close}</Dialog.Close>
              </div>
            </div>
          ) : (
            <form
              className="contents space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void submit(event.currentTarget);
              }}
            >
              <div className="grid gap-2">
                <label htmlFor={`${id}-name`}>
                  {labels.name} <span aria-hidden="true">*</span>
                </label>
                <input
                  className={inputClass}
                  id={`${id}-name`}
                  name="name"
                  autoComplete="name"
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
                  autoComplete="email"
                  required
                  readOnly={pending}
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor={`${id}-role`}>{labels.role}</label>
                <NativeSelect
                  id={`${id}-role`}
                  name="role"
                  defaultValue="employee"
                  disabled={pending}
                  className={inputClass}
                >
                  {employeeRoleSchema.options.map((role) => (
                    <option key={role} value={role}>
                      {getEmployeeRoleLabel(role, labels)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <EmployeeFunctionField id={`${id}-function`} disabled={pending} labels={labels} />
              {failed && (
                <p role="alert" className="text-destructive">
                  {labels.createError}
                </p>
              )}
              <div
                data-dialog-footer
                className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-3 bg-background px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80"
              >
                <Dialog.Close type="button" className={outlineButtonClass} disabled={pending}>
                  {labels.cancel}
                </Dialog.Close>
                <Button variant="primary" type="submit" disabled={pending}>
                  {pending ? labels.adding : labels.save}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
