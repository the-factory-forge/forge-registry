"use client";

import { Dialog } from "@base-ui/react/dialog";
import { CheckIcon, SearchIcon, UsersIcon } from "lucide-react";
import { useRef, useState, type ReactElement, type ReactNode } from "react";

import { buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { EmployeeAvatar } from "@/components/plugins/employees/employee-avatar";
import { cn } from "@/components/utils/cn";

export interface EmployeePickerOption {
  id: string;
  name: string;
  email?: string | null;
  image?: string | null;
  phoneNumber?: string | null;
}

const defaultLabels = {
  title: "Select employee",
  search: "Search employees",
  count: "{shown} of {total} employees",
  current: "Current: {name}",
  none: "None",
  unassigned: "Leave this field unassigned",
  noContact: "No contact details",
  empty: "No employees found",
  tryAgain: "Try a different name or email.",
  close: "Close",
};
export type EmployeePickerLabels = typeof defaultLabels;

interface EmployeePickerDialogProps {
  employees: readonly EmployeePickerOption[];
  selectedEmployee?: EmployeePickerOption;
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (id: string) => void;
  onClear?: () => void;
  disabled?: boolean;
  trigger?: ReactElement;
  labels?: Partial<EmployeePickerLabels>;
  description?: string;
  children?: ReactNode;
  showScrollFade?: boolean;
}

export function EmployeePickerDialog({ trigger, disabled, ...props }: EmployeePickerDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        disabled={disabled}
        render={
          trigger ?? (
            <button type="button" className={buttonStyles("outline")}>
              {props.labels?.title ?? defaultLabels.title}
            </button>
          )
        }
      />
      <EmployeePickerPopup {...props} disabled={disabled} onDismiss={() => setOpen(false)} />
    </Dialog.Root>
  );
}

/** Reuse the picker inside a caller-owned Dialog.Root with its own trigger. */
export function EmployeePickerPopup({
  employees,
  selectedEmployee,
  search,
  onSearchChange,
  onSelect,
  onClear,
  disabled,
  onDismiss,
  finalFocus,
  labels: overrides,
  description,
  children,
  showScrollFade = true,
}: Omit<EmployeePickerDialogProps, "trigger"> & {
  onDismiss?: () => void;
  finalFocus?: Dialog.Popup.Props["finalFocus"];
}) {
  const labels = { ...defaultLabels, ...overrides };

  const searchInput = useRef<HTMLInputElement>(null);
  const term = search.trim().toLocaleLowerCase();
  const results = employees
    .filter(
      (person) =>
        person.name.toLocaleLowerCase().includes(term) ||
        person.email?.toLocaleLowerCase().includes(term),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const options: (EmployeePickerOption | null)[] = onClear ? [null, ...results] : results;

  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30" />
      <Dialog.Popup
        finalFocus={finalFocus}
        initialFocus={(interaction) => (interaction === "touch" ? true : searchInput.current)}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-3xl bg-popover p-6 text-sm text-popover-foreground shadow-lg ring-1 ring-border",
          showScrollFade && "pb-0",
        )}
      >
        <div>
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-base font-semibold">{labels.title}</Dialog.Title>
            <DialogCloseButton label={labels.close} />
          </div>
          {description && (
            <Dialog.Description className="mt-1 text-muted-foreground">
              {description}
            </Dialog.Description>
          )}
        </div>
        <div className="relative">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            ref={searchInput}
            aria-label={labels.search}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!disabled && !onClear && results.length === 1) {
                onSelect(results[0].id);
                onDismiss?.();
              }
            }}
            placeholder={labels.search + "..."}
            className="h-10 w-full rounded-md border border-input bg-transparent pr-3 pl-9 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {children}
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {labels.count
              .replace("{shown}", String(results.length))
              .replace("{total}", String(employees.length))}
          </span>
          {selectedEmployee && (
            <span>{labels.current.replace("{name}", () => selectedEmployee.name)}</span>
          )}
        </div>
        <div
          className={cn(
            "-mx-1 max-h-[min(24rem,50dvh)] min-h-0 space-y-2 overflow-y-auto px-1 py-1",
            showScrollFade && "max-h-[calc(min(24rem,50dvh)+1.5rem)] scroll-pb-9 pb-9",
          )}
        >
          {options.map((person) => {
            const selected = person ? person.id === selectedEmployee?.id : !selectedEmployee;
            return (
              <button
                key={person ? "employee-" + person.id : "clear"}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md border border-border bg-background p-3 text-left outline-none hover:border-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                  selected && "border-primary bg-accent",
                )}
                onClick={() => {
                  if (person) onSelect(person.id);
                  else onClear?.();
                  onDismiss?.();
                }}
              >
                {person ? (
                  <EmployeeAvatar employee={person} className="size-12 bg-muted" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid size-12 shrink-0 place-items-center rounded-full bg-muted"
                  >
                    —
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {person?.name ?? labels.none}
                  </span>
                  <span className="mt-0.5 block truncate text-muted-foreground">
                    {person
                      ? person.email || person.phoneNumber || labels.noContact
                      : labels.unassigned}
                  </span>
                </span>
                {selected && (
                  <span className="grid size-7 shrink-0 place-items-center rounded-full border border-primary text-primary">
                    <CheckIcon aria-hidden="true" className="size-4" />
                  </span>
                )}
              </button>
            );
          })}
          {results.length === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border px-6 py-10 text-center">
              <UsersIcon aria-hidden="true" className="size-8 text-muted-foreground" />
              <p className="font-medium">{labels.empty}</p>
              <p className="text-muted-foreground">{labels.tryAgain}</p>
            </div>
          )}
        </div>
        {showScrollFade && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-8 rounded-b-[inherit] bg-popover/90 [mask-image:linear-gradient(to_bottom,transparent,black)] supports-backdrop-filter:backdrop-blur-md forced-colors:hidden"
          />
        )}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}
