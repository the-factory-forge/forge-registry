"use client";

import { FunnelIcon } from "lucide-react";
import { useState } from "react";

import { ExpandingButtonLabel, buttonStyles } from "@/components/buttons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";
import { IconTooltip } from "@/components/icon-tooltip";
import { statusBadgeClass } from "@/components/status-toggle";
import { cn } from "@/components/utils/cn";

export interface TableStatusFilterProps<Status extends string> {
  statusFilter?: Status;
  onStatusFilterChange?: (status: Status | undefined) => void;
}

export function useTableStatusFilter<Status extends string>({
  statusFilter,
  onStatusFilterChange,
}: TableStatusFilterProps<Status>) {
  const [localStatus, setLocalStatus] = useState(statusFilter);
  return {
    status: onStatusFilterChange ? statusFilter : localStatus,
    onChange: onStatusFilterChange ?? setLocalStatus,
  };
}

export const tableStatusBadgeClass = cn(
  statusBadgeClass,
  "shrink-0 before:size-1.5 before:shrink-0 before:rounded-full before:bg-current",
);

export function TableStatusFilter<Status extends string>({
  status,
  onChange,
  options,
  label = "Filter by status",
  allLabel = "All statuses",
}: {
  status?: Status;
  onChange: (status: Status | undefined) => void;
  options: readonly { value: Status; label: string; className: string }[];
  label?: string;
  allLabel?: string;
}) {
  const selected = options.find((option) => option.value === status);
  const triggerLabel = selected ? `${label}: ${selected.label}` : label;
  return (
    <DropdownMenu>
      <IconTooltip label={triggerLabel} disabled={!!selected}>
        <DropdownMenuTrigger
          aria-label={triggerLabel}
          className={cn(
            buttonStyles(selected ? "secondary" : "outline"),
            "max-w-full gap-0 px-2.75 md:px-1.75",
            selected && "border border-border hover:brightness-95",
            selected?.className,
          )}
        >
          <span className={cn("inline-flex min-w-0 items-center", selected?.className)}>
            <FunnelIcon
              aria-hidden="true"
              className={cn("size-4 shrink-0", selected && "fill-current")}
            />
            {options.map((option) => (
              <ExpandingButtonLabel key={option.value} expanded={option === selected}>
                {option.label}
              </ExpandingButtonLabel>
            ))}
          </span>
        </DropdownMenuTrigger>
      </IconTooltip>
      <DropdownMenuContent align="end" className="w-max max-w-[calc(100vw-2rem)] rounded-xl">
        <DropdownMenuRadioGroup
          aria-label={label}
          value={selected?.value ?? ""}
          onValueChange={(value) =>
            onChange(options.find((option) => option.value === value)?.value)
          }
        >
          <DropdownMenuRadioItem value="" closeOnClick className="min-h-10 rounded-md md:min-h-8">
            <span className={cn(tableStatusBadgeClass, "bg-muted text-foreground")}>
              {allLabel}
            </span>
          </DropdownMenuRadioItem>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick
              className="min-h-10 rounded-md md:min-h-8"
            >
              <span className={cn(tableStatusBadgeClass, option.className)}>{option.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
