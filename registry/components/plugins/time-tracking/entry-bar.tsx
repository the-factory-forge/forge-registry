"use client";
import { Combobox } from "@base-ui/react/combobox";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  DollarSignIcon,
  SearchIcon,
  TagIcon,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode, type Ref } from "react";

import { Button, buttonStyles, IconButton } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { TimeField, fieldStyle } from "@/components/plugins/time-tracking/fields";
import { categoryPickerLabels, type TimeLabels } from "@/components/plugins/time-tracking/labels";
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
    !!project &&
    requested &&
    (project.allowBillable !== false ||
      (original?.projectId === project.id && original.billable === true))
  );
}

export interface TimeCreationProps {
  onCreateProject?: (name: string) => Promise<TimeProject>;
  onCreateCategory?: (name: string) => Promise<{ id: string; name: string }>;
}

function CreateOption({
  label,
  onCreate,
  labels,
  disabled,
  onPendingChange,
}: {
  onPendingChange: (pending: boolean) => void;
  label: string;
  onCreate: (name: string) => Promise<void>;
  labels: TimeLabels;
  disabled: boolean;
}) {
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function create() {
    if (!name.trim() || pending || disabled) return;
    setPending(true);
    onPendingChange(true);
    setError(false);
    try {
      await onCreate(name.trim());
      setName("");
    } catch {
      setError(true);
    } finally {
      setPending(false);
      onPendingChange(false);
    }
  }
  return (
    <div className="grid shrink-0 grid-cols-[1fr_auto] items-end gap-2 border-t border-border p-4 sm:px-6 [&>button]:h-10 [&>p]:col-span-full">
      <label className="block min-w-0 text-xs font-medium">
        {label}
        <input
          value={name}
          maxLength={250}
          disabled={pending || disabled}
          placeholder={labels.newName}
          className={fieldStyle + " mt-1 w-full"}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") return;
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              void create();
            }
          }}
        />
      </label>
      <Button
        type="button"
        disabled={pending || disabled || !name.trim()}
        onClick={() => void create()}
      >
        {pending ? labels.saving : labels.create}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {labels.error}
        </p>
      )}
    </div>
  );
}

function PickerPopup({
  title,
  labels,
  creating,
  searchRef,
  children,
}: {
  title: string;
  labels: TimeLabels;
  creating: boolean;
  searchRef: React.RefObject<HTMLInputElement | null>;
  children: ReactNode;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
      <Dialog.Popup
        initialFocus={searchRef}
        className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-xl border border-border bg-background text-foreground shadow-lg"
      >
        <header
          data-dialog-header
          className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5"
        >
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          <DialogCloseButton label={labels.close} disabled={creating} />
        </header>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

function PickerResults({
  search,
  searchRef,
  children,
}: {
  search: string;
  searchRef: Ref<HTMLInputElement>;
  children: ReactNode;
}) {
  return (
    <>
      <div className="relative mx-4 mt-3 shrink-0 sm:mx-6">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Combobox.Input
          ref={searchRef}
          aria-label={search}
          placeholder={search}
          className={cn(fieldStyle, "ps-9 max-sm:pe-2 max-sm:placeholder:text-sm")}
        />
      </div>
      <div className="mx-2 my-2 h-[min(18rem,45dvh)] min-h-24 overflow-y-auto overscroll-contain p-1 sm:mx-4">
        {children}
      </div>
    </>
  );
}

function PickerOption({ value, name }: { value: string | TimeProject; name: string }) {
  return (
    <Combobox.Item
      value={value}
      className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 text-sm data-disabled:cursor-not-allowed data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-medium"
    >
      {typeof value !== "string" && (
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
      )}
      <span className="min-w-0 flex-1 break-words">{name}</span>
      <Combobox.ItemIndicator>
        <CheckIcon className="size-4" aria-hidden="true" />
      </Combobox.ItemIndicator>
    </Combobox.Item>
  );
}

export function EntryCategoryPicker({
  categories,
  value,
  onChange,
  onCreate,
  disabled,
  labels,
}: {
  categories: readonly { id: string; name: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
  onCreate?: TimeCreationProps["onCreateCategory"];
  disabled: boolean;
  labels: TimeLabels;
}) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string }[]>([]);
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const options = useMemo(() => {
    const names = new Map(categories.map(({ id, name }) => [id, name]));
    for (const category of created) {
      if (!names.has(category.id)) names.set(category.id, category.name);
    }
    return names;
  }, [categories, created]);
  if (!options.size && !onCreate) return null;
  const ids = [...options.keys()];
  const label = labels.category + ": " + ((value && options.get(value)) || labels.uncategorized);
  function choose(id: string | null) {
    onChange(id);
    setOpen(false);
  }
  const categoryName = (id: string) => options.get(id) ?? "";
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (creating) details.cancel();
        else setOpen(next);
      }}
    >
      <Dialog.Trigger
        type="button"
        disabled={disabled}
        aria-label={label}
        title={label}
        className={cn(
          buttonStyles("plain"),
          "flex h-10 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-primary aria-expanded:text-primary-foreground md:h-9",
          value && "bg-primary/10 text-primary",
        )}
      >
        <TagIcon className="size-4" aria-hidden="true" />
      </Dialog.Trigger>
      <PickerPopup
        title={labels.category}
        labels={labels}
        creating={creating}
        searchRef={searchRef}
      >
        <Combobox.Root<string>
          inline
          open
          autoHighlight
          items={ids}
          value={value}
          onValueChange={(next) => {
            if (next != null) choose(next);
          }}
          itemToStringLabel={categoryName}
          disabled={disabled || creating}
        >
          <PickerResults
            search={labels.searchCategories ?? categoryPickerLabels.searchCategories}
            searchRef={searchRef}
          >
            {value && (
              <Button
                type="button"
                variant="plain"
                disabled={disabled || creating}
                onClick={() => choose(null)}
              >
                {labels.uncategorized}
              </Button>
            )}
            <Combobox.Empty className="px-2 py-3 text-sm text-muted-foreground empty:hidden">
              {labels.noCategories ?? categoryPickerLabels.noCategories}
            </Combobox.Empty>
            <Combobox.List>
              {(id: string) => <PickerOption key={id} value={id} name={categoryName(id)} />}
            </Combobox.List>
          </PickerResults>
        </Combobox.Root>
        {onCreate && (
          <CreateOption
            label={labels.createCategory}
            labels={labels}
            disabled={disabled}
            onPendingChange={setCreating}
            onCreate={async (name) => {
              const category = await onCreate(name);
              setCreated((rows) => [...rows, category]);
              choose(category.id);
            }}
          />
        )}
      </PickerPopup>
    </Dialog.Root>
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
  onCreate,
  disabled,
  labels,
  className,
}: {
  projects: readonly TimeProject[];
  selected: TimeProject | null;
  open?: boolean;
  onOpen?: (open: boolean) => void;
  onSelect: (project: TimeProject | null) => void;
  onCreate?: TimeCreationProps["onCreateProject"];
  disabled: boolean;
  labels: TimeLabels;
  className?: string;
}) {
  const [created, setCreated] = useState<TimeProject[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [localOpen, setLocalOpen] = useState(false);
  const setOpen = (value: boolean) => {
    setLocalOpen(value);
    onOpen?.(value);
  };
  const groups = useMemo(() => {
    const customers = new Map<string, TimeProject[]>();
    for (const project of [
      ...projects,
      ...created.filter((p) => !projects.some((row) => row.id === p.id)),
    ]) {
      const label = project.customer ?? "";
      if (!customers.has(label)) customers.set(label, []);
      customers.get(label)!.push(project);
    }
    return Array.from(customers, ([label, items]) => ({ label, items }));
  }, [projects, created]);
  function choose(project: TimeProject | null) {
    onSelect(project);
    setOpen(false);
  }
  return (
    <Dialog.Root
      open={open ?? localOpen}
      onOpenChange={(next, details) => {
        if (creating) details.cancel();
        else setOpen(next);
      }}
    >
      <Dialog.Trigger
        type="button"
        disabled={disabled}
        aria-label={labels.project + ": " + (selected?.name ?? labels.noProject)}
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
        <span className="truncate">{selected?.name ?? labels.noProject}</span>
        <ChevronDownIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      </Dialog.Trigger>
      <PickerPopup title={labels.choose} labels={labels} creating={creating} searchRef={searchRef}>
        <Combobox.Root<TimeProject>
          inline
          open
          autoHighlight
          items={groups}
          value={selected}
          onValueChange={(next) => {
            if (next) choose(next);
          }}
          itemToStringLabel={(p) => [p.name, p.customer].filter(Boolean).join(" ")}
          isItemEqualToValue={(a, b) => a.id === b.id}
          disabled={disabled || creating}
        >
          <PickerResults search={labels.search} searchRef={searchRef}>
            <Button
              variant="plain"
              disabled={disabled || creating}
              aria-pressed={!selected}
              className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-medium"
              onClick={() => choose(null)}
            >
              <span aria-hidden="true" className="size-2 rounded-full bg-muted-foreground" />
              {labels.noProject}
              {!selected && <CheckIcon className="ms-auto size-4" aria-hidden="true" />}
            </Button>
            <Combobox.Empty className="px-2 py-3 text-sm text-muted-foreground empty:hidden">
              {labels.noProjects}
            </Combobox.Empty>
            <Combobox.List>
              {(group: { label: string; items: TimeProject[] }) => (
                <Combobox.Group key={group.label} items={group.items}>
                  {group.label && (
                    <Combobox.GroupLabel className="block px-2 pt-3 pb-1 text-xs font-medium break-words text-muted-foreground">
                      {group.label}
                    </Combobox.GroupLabel>
                  )}
                  <Combobox.Collection>
                    {(project: TimeProject) => (
                      <PickerOption key={project.id} value={project} name={project.name} />
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </PickerResults>
        </Combobox.Root>
        {onCreate && (
          <CreateOption
            label={labels.createProject}
            labels={labels}
            disabled={disabled}
            onPendingChange={setCreating}
            onCreate={async (name) => {
              const project = await onCreate(name);
              setCreated((rows) => [...rows, project]);
              choose(project);
            }}
          />
        )}
      </PickerPopup>
    </Dialog.Root>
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
  taskRequired,
  onTaskSubmit,
  children,
  timeRange,
}: {
  labels: TimeLabels;
  pending: boolean;
  taskName: string;
  onTaskChange: (name: string) => void;
  taskRef?: Ref<HTMLInputElement>;
  taskRequired?: boolean;
  onTaskSubmit?: () => void;
  children: ReactNode;
  timeRange?: ReactNode;
}) {
  return (
    <div className="@container/entry min-w-0 flex-1 rounded-xl border border-input bg-card text-card-foreground focus-within:border-ring">
      <div className="flex flex-wrap items-center gap-x-1 px-2 py-1 @min-[32rem]/entry:ps-4">
        <label className="flex w-full min-w-0 items-center @min-[32rem]/entry:flex-[1_1_12rem]">
          {taskRequired && (
            <span aria-hidden="true" className="text-muted-foreground">
              *
            </span>
          )}
          <input
            ref={taskRef}
            required={taskRequired}
            aria-label={labels.task}
            placeholder={labels.prompt}
            maxLength={250}
            disabled={pending}
            value={taskName}
            onChange={(e) => onTaskChange(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && onTaskSubmit) {
                event.preventDefault();
                onTaskSubmit();
              }
            }}
            className="h-10 w-full min-w-0 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <div className="flex max-w-full min-w-0 grow flex-wrap items-center gap-1 @min-[32rem]/entry:flex-initial @min-[32rem]/entry:flex-nowrap">
          {children}
        </div>
        {timeRange}
      </div>
    </div>
  );
}
