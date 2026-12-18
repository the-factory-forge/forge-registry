"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Dialog } from "@base-ui/react/dialog";
import { CheckIcon, SearchIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { DialogCloseButton } from "@/components/dialog-close-button";
import { cn } from "@/components/utils/cn";
import { submitDialogOnShortcut } from "@/components/utils/dialog-submit";

export interface PickerDialogProps {
  title: string;
  closeLabel: string;
  pending?: boolean;
  className?: string;
  finalFocus?: Dialog.Popup.Props["finalFocus"];
  children: ReactNode;
}

/** Place inside a Dialog.Root so the caller owns the trigger and dismissal. */
export function PickerDialog({
  title,
  closeLabel,
  pending,
  finalFocus,
  className,
  children,
}: PickerDialogProps) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
      <Dialog.Popup
        ref={popup}
        initialFocus={(type) =>
          type === "touch" ? true : (popup.current?.querySelector("input") ?? true)
        }
        finalFocus={finalFocus}
        onKeyDownCapture={submitDialogOnShortcut}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-background p-4 text-foreground shadow-lg sm:p-6",
          className,
        )}
      >
        <header data-dialog-header className="flex shrink-0 items-center justify-between gap-3">
          <Dialog.Title className="min-w-0 text-lg font-semibold wrap-anywhere">
            {title}
          </Dialog.Title>
          <DialogCloseButton label={closeLabel} disabled={pending} />
        </header>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

interface Option {
  id: string;
  name: string;
  detail?: string;
}

export interface PickerListProps {
  options: Option[];
  searchLabel: string;
  emptyLabel: string;
  disabled?: boolean;
  selectedId?: string;
  onSelect: (id: string | null) => void;
}

export function PickerList({
  options,
  searchLabel,
  emptyLabel,
  disabled,
  selectedId,
  onSelect,
}: PickerListProps) {
  return (
    <Combobox.Root<Option>
      inline
      open
      autoHighlight
      disabled={disabled}
      items={options}
      value={options.find((item) => item.id === selectedId) ?? null}
      isItemEqualToValue={(a, b) => a.id === b.id}
      itemToStringLabel={(item) => [item.name, item.detail].filter(Boolean).join(" ")}
      onValueChange={(item) => {
        if (item) onSelect(item.id);
      }}
    >
      <div className="relative shrink-0">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Combobox.Input
          onChange={() => {
            if (selectedId) onSelect(null);
          }}
          aria-label={searchLabel}
          placeholder={searchLabel}
          className="h-10 w-full rounded-lg border border-input bg-background ps-9 pe-3 text-base outline-none focus:ring-2 focus:ring-ring md:text-sm"
        />
      </div>
      <div className="-mx-2 max-h-[min(18rem,45dvh)] min-h-12 overflow-y-auto overscroll-contain">
        <Combobox.Empty className="px-2 py-3 text-sm text-muted-foreground empty:hidden">
          {emptyLabel}
        </Combobox.Empty>
        <Combobox.List aria-label={searchLabel}>
          {(option: Option) => (
            <Combobox.Item
              key={option.id}
              value={option}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm data-disabled:cursor-not-allowed data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-medium"
            >
              <span className="min-w-0 flex-1 wrap-anywhere">
                {option.name}
                {option.detail && (
                  <span className="block text-xs text-muted-foreground">{option.detail}</span>
                )}
              </span>
              <Combobox.ItemIndicator>
                <CheckIcon className="size-4" aria-hidden="true" />
              </Combobox.ItemIndicator>
            </Combobox.Item>
          )}
        </Combobox.List>
      </div>
    </Combobox.Root>
  );
}
