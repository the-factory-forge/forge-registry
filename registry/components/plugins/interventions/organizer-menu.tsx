"use client";
import { Dialog } from "@base-ui/react/dialog";
import { ChevronDownIcon, PencilIcon } from "lucide-react";
import { useState, useRef } from "react";

import { Button, buttonStyles } from "@/components/buttons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuItem,
} from "@/components/dropdown-menu";
import { StatusBadge } from "@/components/status";

type Person = { name: string; email: string };

export function OrganizerMenu<T extends Person>({
  organizer,
  people,
  label,
  badge,
  disabled,
  custom,
  confirmation,
  onSelect,
}: ChangeOptions<T> & {
  organizer: Person;
  people: readonly T[];
  badge?: string;
  custom?: { label: string; onClick: () => void };
}) {
  const { trigger, select, dialog } = useOrganizerChange(organizer, {
    label,
    disabled,
    confirmation,
    onSelect,
  });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          type="button"
          aria-label={label}
          className={
            badge
              ? "inline-flex min-h-10 items-center gap-1 rounded-md hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring"
              : buttonStyles()
          }
        >
          {badge ? (
            <>
              <StatusBadge tone="info">{badge}</StatusBadge>
              <ChevronDownIcon className="size-3" aria-hidden="true" />
            </>
          ) : (
            <>
              <PencilIcon aria-hidden="true" />
              {label}
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="max-h-[min(22rem,var(--available-height))] w-max max-w-[calc(100vw-2rem)] overflow-y-auto"
        >
          <DropdownMenuRadioGroup
            aria-label={label}
            value={organizer.email.toLowerCase()}
            onValueChange={(email) => {
              const person = people.find((p) => p.email.toLowerCase() === email);
              if (!person || email === organizer.email.toLowerCase()) return;
              select(person);
            }}
          >
            {people.map((person) => (
              <DropdownMenuRadioItem
                key={person.email}
                value={person.email.toLowerCase()}
                closeOnClick
              >
                <span className="min-w-0 break-all whitespace-normal">
                  {person.name}
                  <span className="block text-xs text-muted-foreground">{person.email}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {custom && <DropdownMenuItem onClick={custom.onClick}>{custom.label}</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  );
}

type ChangeOptions<T> = {
  label: string;
  disabled?: boolean;
  confirmation?: { description: string; cancel: string; confirm: string; error: string };
  onSelect: (person: T) => Promise<void> | void;
};

export type OrganizerSelection = ChangeOptions<Person & { id: string }> & {
  employeeIds: readonly string[];
};

export function useOrganizerChange<T extends Person>(
  organizer?: Person,
  options?: ChangeOptions<T>,
) {
  const { label, disabled, confirmation, onSelect } = options ?? {};
  const trigger = useRef<HTMLButtonElement>(null);
  const [choice, setChoice] = useState<T>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => {
    setChoice(undefined);
    setFailed(false);
  };
  async function confirm() {
    if (!choice || pending || disabled || !onSelect) return;
    setPending(true);
    try {
      await onSelect(choice);
      close();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  function select(person: T) {
    if (!onSelect || disabled || pending) return;
    if (confirmation) setChoice(person);
    else void onSelect(person);
  }
  const dialog = organizer && confirmation && (
    <Dialog.Root
      open={Boolean(choice)}
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup
          finalFocus={trigger}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border border-border bg-card p-5 text-sm text-card-foreground shadow-xl"
        >
          <Dialog.Title className="text-base font-semibold">{label}</Dialog.Title>
          <Dialog.Description className="break-words">
            {organizer.email} → {choice?.email}
            <br />
            {confirmation.description}
          </Dialog.Description>
          {failed && (
            <p role="alert" className="text-destructive">
              {confirmation.error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close disabled={pending} className={buttonStyles()}>
              {confirmation.cancel}
            </Dialog.Close>
            <Button
              disabled={disabled || pending}
              aria-busy={pending}
              variant="primary"
              onClick={() => void confirm()}
            >
              {confirmation.confirm}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
  return { trigger, select, dialog };
}
