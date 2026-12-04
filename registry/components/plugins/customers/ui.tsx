"use client";
import { Avatar } from "@base-ui/react/avatar";
import { ChevronDownIcon } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";

import { useActionToast } from "@/components/action-toast";
import { IconButton, buttonStyles } from "@/components/buttons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";
import type { CustomersLabels } from "@/components/plugins/customers/labels";
import type { Customer } from "@/components/plugins/customers/types";
import { customerDisplayName, customerInitials } from "@/components/plugins/customers/utils";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { ErrorBadge } from "@/components/status";
import { statusBadgeTargetClass } from "@/components/status-toggle";
import { tableStatusBadgeClass } from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import { editorInvalidClass } from "@/components/utils/editor-form";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export const cardClass = "rounded-xl border border-border bg-card p-6 text-card-foreground";
export const buttonClass = buttonStyles("secondary");
export const primaryButtonClass = buttonStyles("primary");
export const outlineButtonClass = buttonStyles("outline");
export const iconButtonClass = buttonStyles("outline", "icon");
export const inputClass = cn(
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm",
  editorInvalidClass,
);

export function useCustomerAction(errorMessage: string, scope?: unknown) {
  const notify = useActionToast();
  const mutation = useMutationAction(scope);
  return {
    pending: mutation.pending,
    feedback: mutation.error ? { error: true, message: errorMessage } : undefined,
    run: (action: () => Promise<void>, success: string, accept?: () => void) =>
      mutation.run(action, () => {
        notify(success);
        accept?.();
      }),
  };
}

export function Feedback({ feedback }: { feedback?: { error: boolean; message: string } }) {
  if (feedback?.error) return <ErrorBadge>{feedback.message}</ErrorBadge>;
  return feedback ? (
    <output className="block text-sm text-muted-foreground">{feedback.message}</output>
  ) : null;
}

export function CustomerAvatar({
  customer,
  large = false,
}: {
  customer: Pick<Customer, "name" | "companyName" | "email" | "image">;
  large?: boolean;
}) {
  const name = customerDisplayName(customer);
  return (
    <Avatar.Root
      className={cn(
        "flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border",
        large && "size-16 text-xl",
      )}
    >
      <Avatar.Image
        src={customer.image ?? undefined}
        alt={name}
        className="size-full object-cover"
      />
      <Avatar.Fallback>{customerInitials(name, customer.email)}</Avatar.Fallback>
    </Avatar.Root>
  );
}

export function CustomerActionButton({
  label,
  onAction,
  labels,
  children,
  disabled = false,
}: {
  label: string;
  onAction: () => Promise<void>;
  labels: CustomersLabels;
  children: ReactNode;
  disabled?: boolean;
}) {
  const action = useCustomerAction(labels.actionError);
  return (
    <div>
      <IconButton
        label={label}
        disabled={disabled || action.pending}
        aria-busy={action.pending}
        onClick={() => void action.run(onAction, labels.actionSuccess)}
      >
        {children}
      </IconButton>
      <Feedback feedback={action.feedback} />
    </div>
  );
}

export function DeleteCustomer({
  customer,
  onDelete,
  labels,
  disabled = false,
  returnFocus,
}: {
  customer: Customer;
  onDelete: (id: string) => Promise<void>;
  labels: CustomersLabels;
  disabled?: boolean;
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  const deletion = useRecordDeletion({
    items: [customer],
    scope: customer.id,
    getName: customerDisplayName,
    onDelete,
    label: labels.deleteCustomer,
    labels,
    disabled,
    returnFocus,
    className: "max-w-md",
  });
  return (
    <>
      <RecordDeleteButton
        label={labels.deleteCustomer}
        disabled={disabled || deletion.pending}
        onClick={(event) => deletion.open(customer.id, event.currentTarget)}
      />
      {deletion.dialog}
    </>
  );
}

export interface StatusBadgeProps<T extends string> {
  value: T;
  options: readonly { value: T; label: string; className?: string }[];
  label: string;
  className?: string;
  disabled?: boolean;
  onChange?: (value: T) => Promise<void>;
  errorMessage: string;
  successMessage: string;
}

export function StatusBadge<T extends string>({
  value,
  options,
  label,
  className,
  disabled,
  onChange,
  errorMessage,
  successMessage,
}: StatusBadgeProps<T>) {
  const [open, setOpen] = useState(false);
  const action = useCustomerAction(errorMessage);
  const selected = options.find((option) => option.value === value);
  const badgeClass = cn(tableStatusBadgeClass, selected?.className, className);
  const text = selected?.label;
  if (!onChange) return <span className={badgeClass}>{text}</span>;
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (!action.pending) setOpen(next);
      }}
    >
      <DropdownMenuTrigger
        aria-label={`${label}: ${text}`}
        disabled={disabled || action.pending}
        aria-busy={action.pending}
        className={cn(
          badgeClass,
          "outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
          statusBadgeTargetClass,
        )}
      >
        {text}
        <ChevronDownIcon className="size-3 shrink-0" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-max max-w-[calc(100vw-2rem)] min-w-48 rounded-xl"
      >
        <DropdownMenuRadioGroup
          value={value}
          aria-label={label}
          onValueChange={(next) => {
            const option = options.find((entry) => entry.value === next);
            if (!option || option.value === value || disabled || action.pending) return;
            void action.run(
              () => onChange(option.value),
              successMessage,
              () => setOpen(false),
            );
          }}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick={false}
              disabled={disabled || action.pending}
              className="min-h-10 rounded-md md:min-h-8"
            >
              <span className={cn(tableStatusBadgeClass, option.className)}>{option.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {action.feedback && (
          <div className="max-w-64 px-2">
            <Feedback feedback={action.feedback} />
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function getCustomerStatusOptions(labels: CustomersLabels) {
  return [
    {
      value: "verified",
      label: labels.verified,
      className: "bg-status-success text-status-success-foreground",
    },
    {
      value: "unverified",
      label: labels.unverified,
      className: "bg-status-pending text-status-pending-foreground",
    },
  ] as const;
}

export function CustomerStatusBadge({
  customer,
  labels,
  onChange,
  disabled,
}: {
  customer: Customer;
  labels: CustomersLabels;
  onChange?: (verified: boolean) => Promise<void>;
  disabled?: boolean;
}) {
  return (
    <StatusBadge
      value={customer.emailVerified ? "verified" : "unverified"}
      options={getCustomerStatusOptions(labels)}
      label={labels.verification(customerDisplayName(customer))}
      disabled={disabled}
      onChange={onChange ? (value) => onChange(value === "verified") : undefined}
      errorMessage={labels.actionError}
      successMessage={labels.saved}
    />
  );
}
