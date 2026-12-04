"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";
import {
  ErrorBadge,
  StatusBadge,
  statusBadgeColors,
  statusBadgeTargetClass,
  tableStatusBadgeClass,
  type StatusTone,
} from "@/components/status";
import { cn } from "@/components/utils/cn";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export interface StatusPickerProps<T extends string> {
  value: T;
  options: readonly { value: T; label: string; tone?: StatusTone; className?: string }[];
  label: string;
  className?: string;
  disabled?: boolean;
  onChange?: (value: T) => void | Promise<void>;
  errorMessage?: string;
  successMessage?: string;
}

export function StatusPicker<T extends string>(props: StatusPickerProps<T>) {
  const selected = props.options.find((option) => option.value === props.value);
  const text = selected?.label ?? props.value;
  const badgeClass = cn(
    tableStatusBadgeClass,
    statusBadgeColors(selected?.tone ?? "neutral"),
    selected?.className,
    props.className,
  );
  if (!props.onChange) return <span className={badgeClass}>{text}</span>;
  return (
    <ActionToastProvider>
      <StatusPickerMenu {...props} onChange={props.onChange} className={badgeClass} text={text} />
    </ActionToastProvider>
  );
}

function StatusPickerMenu<T extends string>({
  value,
  options,
  label,
  disabled,
  onChange,
  errorMessage = "Could not update the status. Please try again.",
  successMessage,
  className,
  text,
}: StatusPickerProps<T> & {
  onChange: (value: T) => void | Promise<void>;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const action = useMutationAction();
  const notify = useActionToast();
  const unavailable = disabled || action.pending;
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (!action.pending) setOpen(next);
      }}
    >
      <DropdownMenuTrigger
        type="button"
        aria-label={`${label}: ${text}`}
        aria-busy={action.pending}
        disabled={unavailable}
        className={cn(
          className,
          statusBadgeTargetClass,
          "outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:hover:brightness-95 disabled:opacity-50",
        )}
      >
        {text}
        <ChevronDownIcon className="size-3 shrink-0 opacity-60" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-max max-w-[calc(100vw-2rem)] rounded-xl motion-reduce:data-closed:animate-none motion-reduce:data-open:animate-none"
      >
        <DropdownMenuRadioGroup
          aria-label={label}
          value={value}
          onValueChange={(next) => {
            const option = options.find((entry) => entry.value === next);
            if (!option || option.value === value || unavailable) return;
            void action.run(
              () => Promise.resolve(onChange(option.value)),
              () => {
                setOpen(false);
                if (successMessage) notify(successMessage);
              },
            );
          }}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick={false}
              disabled={unavailable}
              className="min-h-11 rounded-md md:min-h-8"
            >
              <StatusBadge withDot tone={option.tone} className={option.className}>
                {option.label}
              </StatusBadge>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {!!action.error && (
          <div className="max-w-64 px-2">
            <ErrorBadge>{errorMessage}</ErrorBadge>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
