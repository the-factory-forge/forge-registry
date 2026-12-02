"use client";
import { Dialog } from "@base-ui/react/dialog";
import { PencilIcon, SendHorizontalIcon, Trash2Icon } from "lucide-react";
import { useState, type ComponentType } from "react";

import { useActionToast, ActionToastProvider } from "@/components/action-toast";
import { buttonStyles, Button, IconButton } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link, type LinkProps } from "@/components/link";
import {
  EmployeeDeleteDialog,
  type EmployeeDeletionAdapter,
} from "@/components/plugins/employees/employee-delete-dialog";
import type { EmployeeEditPageProps } from "@/components/plugins/employees/employee-edit-page";
import { EmployeeWebsiteStatus } from "@/components/plugins/employees/employee-website-status";
import { employeeLabels, type EmployeeLabels } from "@/components/plugins/employees/labels";
import type { Employee, VerificationResult } from "@/components/plugins/employees/schema";
import { iconButtonClass, dialogClass } from "@/components/plugins/employees/styles";
import { cn } from "@/components/utils/cn";
import {
  tableActionCellClass,
  tableActionsClass,
  tableCellClass,
} from "@/components/utils/table-styles";
import { useMutationAction } from "@/components/utils/use-optimistic-action";
export interface EmployeeActionCallbacks {
  getEmployeeHref?: (employee: Employee) => string;
  linkComponent?: ComponentType<LinkProps>;
  deletion?: EmployeeDeletionAdapter;
  /** @deprecated Supply editing callbacks to EmployeeEditPage. */
  onUpdate?: EmployeeEditPageProps["onUpdate"];
  /** @deprecated Supply photo controls to EmployeeEditPage. */
  onUploadPhoto?: EmployeeEditPageProps["onUploadPhoto"];
  /** @deprecated Supply photo controls to EmployeeEditPage. */
  photoOptions?: EmployeeEditPageProps["photoOptions"];
  /** Persist public-profile visibility and refresh the host's employee data. */
  onSetWebsitePublished?: (id: string, published: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** @deprecated The employee list no longer provides an access toggle. */
  onSetBan?: (id: string, banned: boolean) => Promise<void>;
  onSendVerification: (id: string) => Promise<VerificationResult>;
}
export interface EmployeeActionsProps extends EmployeeActionCallbacks {
  employee: Employee;
  currentUserId: string;
  labels?: Partial<EmployeeLabels>;
  className?: string;
  disabled?: boolean;
}
function EmployeeActionsContent({
  employee,
  currentUserId,
  getEmployeeHref = (row) => `/employees/${encodeURIComponent(row.id)}`,
  linkComponent: HostLink = Link,
  onSetWebsitePublished,
  onDelete,
  deletion,
  onSendVerification,
  labels: overrides,
  className,
  disabled = false,
  tableCells = false,
}: EmployeeActionsProps & { tableCells?: boolean }) {
  const labels = { ...employeeLabels, ...overrides };
  const editLabel = `${labels.edit} ${employee.name}`;
  const [deleting, setDeleting] = useState(false);
  const mutation = useMutationAction(`${currentUserId}:${employee.id}`);
  const pending = mutation.pending;
  const [actionKind, setFailedAction] = useState<string | null>(null);
  const failedAction = mutation.error ? actionKind : null;
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const notify = useActionToast();
  const isSelf = employee.id === currentUserId;
  const emailAction = employee.mustChangePassword ? labels.sendInvitation : labels.sendEmail;
  function run<T>(
    kind: "remove" | "send" | "website",
    action: () => Promise<T>,
    accept?: (result: T) => void,
  ) {
    if (disabled || pending) return;
    setFailedAction(kind);
    setFeedback(null);
    return mutation.run(action, accept);
  }
  const actions = (
    <div className={cn("flex flex-col items-end gap-1", className)}>
      <div className={tableActionsClass}>
        <IconButton
          disabled={
            disabled ||
            pending ||
            employee.banned ||
            (!employee.mustChangePassword && employee.emailVerified)
          }
          label={`${emailAction} ${employee.name}`}
          onClick={() =>
            void run(
              "send",
              () => onSendVerification(employee.id),
              ({ status }) => {
                if (status === "unavailable") {
                  setFeedback({ error: true, message: labels.emailUnavailable });
                } else {
                  notify(
                    status === "verified"
                      ? labels.verified
                      : employee.mustChangePassword
                        ? labels.invitationSent
                        : labels.emailSent,
                  );
                }
              },
            )
          }
        >
          <SendHorizontalIcon aria-hidden="true" />
        </IconButton>
        {disabled || pending ? (
          <IconButton disabled label={editLabel}>
            <PencilIcon aria-hidden="true" />
          </IconButton>
        ) : (
          <IconTooltip label={editLabel}>
            <HostLink
              href={getEmployeeHref(employee)}
              className={iconButtonClass}
              aria-label={editLabel}
            >
              <PencilIcon aria-hidden="true" />
            </HostLink>
          </IconTooltip>
        )}
        {deletion ? (
          <EmployeeDeleteDialog
            employees={[employee]}
            adapter={deletion}
            labels={labels}
            disabled={disabled || pending || isSelf}
          />
        ) : (
          <Dialog.Root
            open={deleting}
            onOpenChange={(open) => {
              if (!pending) {
                setFailedAction(null);
                setDeleting(open);
              }
            }}
          >
            <IconTooltip label={`${labels.delete} ${employee.name}`}>
              <Dialog.Trigger
                disabled={disabled || pending || isSelf}
                className={buttonStyles("destructive", "icon")}
                aria-label={`${labels.delete} ${employee.name}`}
              >
                <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
              </Dialog.Trigger>
            </IconTooltip>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
              <Dialog.Popup className={dialogClass}>
                <div
                  data-dialog-header
                  className="sticky top-0 z-20 -mx-6 space-y-2 bg-background px-6 pt-5 pb-0 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
                      {labels.deleteTitle}
                    </Dialog.Title>
                    <DialogCloseButton label={labels.close} disabled={pending} />
                  </div>
                  <Dialog.Description className="text-sm text-muted-foreground">
                    {labels.deleteDescription.replace("{name}", employee.name)}
                  </Dialog.Description>
                </div>
                {failedAction === "remove" && (
                  <p role="alert" className="text-destructive">
                    {labels.deleteError}
                  </p>
                )}
                <div
                  data-dialog-footer
                  className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-3 bg-background px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-background/80"
                >
                  <Button disabled={pending} onClick={() => setDeleting(false)}>
                    {labels.cancel}
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={disabled || pending || isSelf}
                    onClick={() =>
                      void run(
                        "remove",
                        () => onDelete(employee.id),
                        () => setDeleting(false),
                      )
                    }
                  >
                    {pending ? labels.deleting : labels.delete}
                  </Button>
                </div>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
      {failedAction === "send" && (
        <p role="alert" className="text-xs text-destructive">
          {labels.emailError}
        </p>
      )}
      {feedback && (
        <p
          role={feedback.error ? "alert" : "status"}
          className={cn(
            "max-w-60 text-xs whitespace-normal",
            feedback.error ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {feedback.message}
        </p>
      )}
    </div>
  );
  if (!tableCells) return actions;
  return (
    <>
      <td className={cn(tableCellClass, "whitespace-nowrap")}>
        <EmployeeWebsiteStatus
          published={employee.websitePublished}
          labels={labels}
          toggleLabel={`${labels.website}: ${employee.name}`}
          disabled={disabled || pending}
          onPressedChange={
            onSetWebsitePublished &&
            ((next) =>
              void run(
                "website",
                () => onSetWebsitePublished(employee.id, next),
                () => notify(labels.websiteUpdated),
              ))
          }
        />
        {failedAction === "website" && (
          <p role="alert" className="max-w-60 text-xs whitespace-normal text-destructive">
            {labels.websiteError}
          </p>
        )}
      </td>
      <td className={tableActionCellClass}>{actions}</td>
    </>
  );
}

export function EmployeeActions(props: EmployeeActionsProps) {
  return (
    <ActionToastProvider>
      <EmployeeActionsContent key={`${props.currentUserId}:${props.employee.id}`} {...props} />
    </ActionToastProvider>
  );
}

export function EmployeeTableActionCells(props: EmployeeActionsProps) {
  return <EmployeeActionsContent {...props} tableCells />;
}
