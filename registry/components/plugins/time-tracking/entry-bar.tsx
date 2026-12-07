"use client";
import { Combobox } from "@base-ui/react/combobox";
import { Popover } from "@base-ui/react/popover";
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  DollarSignIcon,
  SearchIcon,
  TagIcon,
} from "lucide-react";
import { useMemo, type ReactNode, type Ref } from "react";

import { buttonStyles, IconButton } from "@/components/buttons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/dropdown-menu";
import { TimeField, fieldStyle } from "@/components/plugins/time-tracking/fields";
import type { TimeLabels } from "@/components/plugins/time-tracking/labels";
import type { TimeEntry } from "@/components/plugins/time-tracking/model";
import { statusBadgeClass } from "@/components/status-toggle";
import { cn } from "@/components/utils/cn";

export interface TimeProject {
  id: string;
  name: string;
  customer?: string;
  allowBillable?: boolean;
}

export function isEntryBillable(
  project: TimeProject | null,
  requested: boolean,
  original?: TimeEntry | null,
) {
  return (
    requested &&
    (project?.allowBillable !== false ||
      (original?.projectId === project.id && original.billable === true))
  );
}

export function EntryCategoryPicker({
  categories,
  value,
  onChange,
  disabled,
  labels,
}: {
  categories: readonly { id: string; name: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabled: boolean;
  labels: TimeLabels;
}) {
  if (!categories.length) return null;
  const label =
    labels.category + ": " + (categories.find((c) => c.id === value)?.name ?? labels.uncategorized);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={label}
        title={label}
        className={cn(
          buttonStyles("plain"),
          "grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-primary aria-expanded:text-primary-foreground md:size-9",
          value && "bg-primary/10 text-primary",
        )}
      >
        <TagIcon className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-72 max-w-[calc(100vw-2rem)] overflow-auto">
        <DropdownMenuRadioGroup
          value={value ?? ""}
          onValueChange={(id) => onChange(id || null)}
          aria-label={labels.category}
        >
          <DropdownMenuRadioItem closeOnClick value="">
            {labels.uncategorized}
          </DropdownMenuRadioItem>
          {categories.map((category) => (
            <DropdownMenuRadioItem closeOnClick value={category.id} key={category.id}>
              {category.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BillableButton({
  value,
  disabled,
  onChange,
  labels,
  className,
}: {
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  labels: TimeLabels;
  className?: string;
}) {
  return (
    <IconButton
      variant="plain"
      label={labels.billable}
      aria-pressed={value}
      disabled={disabled}
      onClick={() => onChange(!value)}
      className={cn(
        "inline-grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 [&_svg]:size-5",
        className,
      )}
    >
      <DollarSignIcon aria-hidden="true" />
    </IconButton>
  );
}

export function ProjectPicker({
  projects,
  selected,
  open,
  onOpen,
  onSelect,
  disabled,
  labels,
  className,
}: {
  projects: readonly TimeProject[];
  selected: TimeProject | null;
  open?: boolean;
  onOpen?: (open: boolean) => void;
  onSelect: (project: TimeProject) => void;
  disabled: boolean;
  labels: TimeLabels;
  className?: string;
}) {
  const groups = useMemo(() => {
    const customers = new Map<string, TimeProject[]>();
    for (const project of projects) {
      const label = project.customer ?? "";
      if (!customers.has(label)) customers.set(label, []);
      customers.get(label)!.push(project);
    }
    return Array.from(customers, ([label, items]) => ({ label, items }));
  }, [projects]);
  return (
    <Combobox.Root<TimeProject>
      items={groups}
      value={selected}
      onValueChange={(next) => {
        if (next) onSelect(next);
      }}
      itemToStringLabel={(p) => [p.name, p.customer].filter(Boolean).join(" ")}
      isItemEqualToValue={(a, b) => a.id === b.id}
      open={open}
      onOpenChange={onOpen}
      disabled={disabled}
      autoHighlight
    >
      <Combobox.Trigger
        aria-label={labels.project + ": " + (selected?.name ?? labels.choose)}
        className={cn(
          buttonStyles("plain"),
          statusBadgeClass,
          "h-10 max-w-full min-w-0 gap-2 border border-border bg-background px-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-expanded:border-primary md:h-9",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-2 shrink-0 rounded-full bg-muted-foreground",
            selected && "bg-primary",
          )}
        />
        <span className="truncate">{selected?.name ?? labels.project}</span>
        <ChevronDownIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner align="end" sideOffset={6} className="z-50">
          <Combobox.Popup className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
            <div className="flex items-center gap-2 border-b border-border px-3">
              <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <Combobox.Input
                aria-label={labels.search}
                placeholder={labels.search}
                className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </div>
            <Combobox.Empty className="px-3 py-2 text-sm text-muted-foreground empty:hidden">
              {labels.noProjects}
            </Combobox.Empty>
            <Combobox.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto p-1 empty:hidden">
              {(group: { label: string; items: TimeProject[] }) => (
                <Combobox.Group key={group.label} items={group.items}>
                  {group.label && (
                    <Combobox.GroupLabel className="block px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                      {group.label}
                    </Combobox.GroupLabel>
                  )}
                  <Combobox.Collection>
                    {(project: TimeProject) => (
                      <Combobox.Item
                        key={project.id}
                        value={project}
                        className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 text-sm data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full bg-primary"
                        />
                        <span className="min-w-0 flex-1 break-words">{project.name}</span>
                        <Combobox.ItemIndicator>
                          <CheckIcon className="size-4" aria-hidden="true" />
                        </Combobox.ItemIndicator>
                      </Combobox.Item>
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

// Accept a compact numeric keyboard as well as a colon-separated clock.
export function normalizeClock(value: string) {
  const parts = /^([01]?\d|2[0-3]):?([0-5]\d)(?::?([0-5]\d))?$/.exec(value);
  return parts ? [parts[1].padStart(2, "0"), parts[2], parts[3] ?? "00"].join(":") : null;
}

export function ManualTimeRange({
  from,
  until,
  startDate,
  endDate,
  onChange,
  disabled,
  labels,
}: {
  from: string;
  until: string;
  startDate: string;
  endDate: string;
  onChange: (
    value: Partial<{ from: string; until: string; startDate: string; endDate: string }>,
  ) => void;
  disabled: boolean;
  labels: TimeLabels;
}) {
  const datesLabel =
    labels.dates + ": " + startDate + (endDate === startDate ? "" : " – " + endDate);
  const clockInput = (key: "from" | "until", value: string) => (
    <input
      aria-label={labels[key]}
      placeholder="00:00:00"
      type="text"
      inputMode="numeric"
      maxLength={8}
      required
      disabled={disabled}
      value={value}
      onChange={(e) => onChange({ [key]: e.target.value })}
      onBlur={(e) => {
        const clock = normalizeClock(e.target.value);
        if (clock && clock !== value) onChange({ [key]: clock });
      }}
      className="h-10 w-[8ch] rounded-sm bg-transparent text-center outline-none placeholder:text-current focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
  return (
    <div className="ms-auto flex max-w-full items-center">
      <div className="flex items-center gap-1 border-s border-border px-2 font-mono text-sm tabular-nums">
        {clockInput("from", from)}
        <span aria-hidden="true">-</span>
        {clockInput("until", until)}
      </div>
      <Popover.Root>
        <Popover.Trigger
          render={
            <IconButton
              variant="plain"
              label={datesLabel}
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-primary aria-expanded:text-primary-foreground md:size-9"
            />
          }
          disabled={disabled}
        >
          <CalendarDaysIcon aria-hidden="true" className="size-4" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner align="end" sideOffset={6} className="z-50">
            <Popover.Popup
              aria-label={labels.dates}
              className="grid max-w-[calc(100vw-2rem)] gap-3 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-lg"
            >
              <TimeField name={labels.from}>
                <input
                  type="date"
                  className={fieldStyle}
                  value={startDate}
                  disabled={disabled}
                  onChange={(e) => {
                    if (e.target.value)
                      onChange({
                        startDate: e.target.value,
                        endDate: endDate === startDate ? "" : endDate,
                      });
                  }}
                />
              </TimeField>
              <TimeField name={labels.until}>
                <input
                  type="date"
                  className={fieldStyle}
                  value={endDate}
                  disabled={disabled}
                  onChange={(e) => {
                    if (e.target.value) onChange({ endDate: e.target.value });
                  }}
                />
              </TimeField>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

export function EntryBar({
  labels,
  pending,
  taskName,
  onTaskChange,
  taskRef,
  children,
  timeRange,
}: {
  labels: TimeLabels;
  pending: boolean;
  taskName: string;
  onTaskChange: (name: string) => void;
  taskRef?: Ref<HTMLInputElement>;
  children: ReactNode;
  timeRange?: ReactNode;
}) {
  return (
    <div className="@container/entry min-w-0 flex-1 rounded-xl border border-input bg-card text-card-foreground focus-within:border-ring">
      <div className="flex flex-wrap items-center gap-x-1 px-2 py-1 @min-[32rem]/entry:ps-4">
        <input
          ref={taskRef}
          aria-label={labels.task}
          placeholder={labels.prompt}
          maxLength={250}
          disabled={pending}
          value={taskName}
          onChange={(e) => onTaskChange(e.target.value)}
          className="h-10 w-full min-w-0 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring @min-[32rem]/entry:flex-[1_1_12rem]"
        />
        <div className="flex max-w-full min-w-0 grow flex-wrap items-center gap-1 @min-[32rem]/entry:flex-initial @min-[32rem]/entry:flex-nowrap">
          {children}
        </div>
        {timeRange}
      </div>
    </div>
  );
}
