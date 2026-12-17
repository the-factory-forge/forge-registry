"use client";
import { Dialog } from "@base-ui/react/dialog";
import { EllipsisIcon, Trash2Icon } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
} from "react";

import { useActionToast } from "@/components/action-toast";
import { Button, IconButton, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { useOptimisticAction } from "@/components/utils/use-optimistic-action";

export interface RecordDeletionLabels {
  deleteDescription: (name: string) => string;
  cancel: string;
  close?: string;
  confirmDelete: string;
  pending: string;
  deleted: string;
  actionError: string;
}

export interface RecordDeletionOptions<T extends { id: string }> {
  items: readonly T[];
  getName: (item: T) => string;
  onDelete?: (id: string) => Promise<void>;
  label: string;
  labels: RecordDeletionLabels;
  scope?: string;
  disabled?: boolean;
  returnFocus?: RefObject<HTMLElement | null>;
  onPendingChange?: (pending: boolean) => void;
  confirmationContent?: (pending: boolean) => ReactNode;
  confirmDisabled?: boolean;
  className?: string;
}

/** Own confirmation outside removable rows; host data remains authoritative. */
export function useRecordDeletion<T extends { id: string }>({
  items,
  getName,
  onDelete,
  label,
  labels,
  scope = "",
  disabled = false,
  returnFocus,
  onPendingChange,
  confirmationContent,
  confirmDisabled = false,
  className,
}: RecordDeletionOptions<T>) {
  const optimistic = useOptimisticAction(items, scope);
  const notify = useActionToast();
  const lock = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  const trigger = useRef<{ element: HTMLElement; id: string; scope: string } | null>(null);
  const [session, setSession] = useState<{
    id: string;
    name: string;
    scope: string;
    submitted: boolean;
    error?: boolean;
  } | null>(null);
  const pending = !!session?.submitted && !session.error;
  const current =
    session?.scope === scope ? items.find((item) => item.id === session.id) : undefined;
  if (session && !session.submitted && (!current || session.scope !== scope || !onDelete)) {
    setSession(null);
  } else if (session && current && session.name !== getName(current)) {
    setSession({ ...session, name: getName(current) });
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function confirm() {
    if (lock.current || disabled || confirmDisabled || !session || !current || !onDelete) return;
    const target = { ...session, name: getName(current), submitted: true, error: undefined };
    lock.current = true;
    setSession(target);
    onPendingChange?.(true);
    try {
      await optimistic.run(
        (rows) => rows.filter((row) => row.id !== target.id),
        () => onDelete(target.id),
      );
      if (mounted.current) {
        setSession(null);
        notify(labels.deleted);
      }
    } catch {
      if (mounted.current) setSession((previous) => previous && { ...previous, error: true });
    } finally {
      lock.current = false;
      if (mounted.current) onPendingChange?.(false);
    }
  }

  return {
    items: optimistic.value,
    pending,
    open(id: string, element: HTMLElement) {
      if (lock.current || disabled || !onDelete) return;
      const item = items.find((row) => row.id === id);
      if (!item) return;
      trigger.current = { element, id, scope };
      setSession({ id, name: getName(item), scope, submitted: false });
    },
    dialog: (
      <Dialog.Root
        open={!!session}
        onOpenChange={(open) => {
          if (!open && !lock.current) setSession(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
          <Dialog.Popup
            initialFocus={cancelRef}
            className={cn(
              "fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 scroll-py-32 space-y-5 overflow-y-auto rounded-xl border border-border bg-card px-6 text-card-foreground shadow-xl",
              className,
            )}
            finalFocus={() => {
              const original = trigger.current;
              const button = original?.element;
              if (
                original?.scope === scope &&
                items.some((item) => item.id === original.id) &&
                button?.isConnected &&
                button.getClientRects().length &&
                !button.matches(":disabled")
              )
                return button;
              // Base UI otherwise picks the container's first tabbable child.
              const fallback = returnFocus?.current;
              queueMicrotask(() => {
                if (fallback?.isConnected) fallback.focus({ preventScroll: true });
              });
              return false;
            }}
          >
            <div
              data-dialog-header
              className="sticky top-0 z-20 -mx-6 mb-0 flex items-start justify-between gap-3 bg-card px-6 pt-5 pb-2 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
            >
              <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
                {label}
              </Dialog.Title>
              <DialogCloseButton label={labels.close ?? labels.cancel} disabled={pending} />
            </div>
            <Dialog.Description className="mb-0 text-sm break-words text-muted-foreground">
              {session && labels.deleteDescription(current ? getName(current) : session.name)}
            </Dialog.Description>
            {confirmationContent?.(pending)}
            <div className="min-h-5 text-sm text-destructive">
              {session?.error && <ErrorBadge>{labels.actionError}</ErrorBadge>}
            </div>
            <div
              data-dialog-footer
              className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-card px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
            >
              <Dialog.Close ref={cancelRef} className={buttonStyles()} disabled={pending}>
                {labels.cancel}
              </Dialog.Close>
              <Button
                variant="destructive"
                disabled={disabled || confirmDisabled || pending || !current || !onDelete}
                aria-busy={pending}
                onClick={() => void confirm()}
              >
                {pending ? labels.pending : labels.confirmDelete}
              </Button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    ),
  };
}

export interface RecordDeleteButtonProps {
  label: string;
  disabled?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
  className?: string;
}

export function RecordDeleteButton({
  label,
  disabled,
  onClick,
  className,
}: RecordDeleteButtonProps) {
  return (
    <IconButton
      variant="destructive"
      label={label}
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={onClick}
      className={cn("size-10 min-h-10 border border-border p-0 md:size-8 md:min-h-8", className)}
    >
      <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
    </IconButton>
  );
}

export function RecordActionsMenu({
  label,
  deleteLabel,
  disabled,
  onDelete,
}: {
  label: string;
  deleteLabel: string;
  disabled: boolean;
  onDelete: (trigger: HTMLButtonElement) => void;
}) {
  const menuTrigger = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={menuTrigger}
        type="button"
        aria-label={label}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-border p-0 hover:bg-muted md:size-8"
        disabled={disabled}
      >
        <EllipsisIcon className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max max-w-[calc(100vw-2rem)]">
        <DropdownMenuItem
          variant="destructive"
          onClick={() => {
            if (menuTrigger.current) onDelete(menuTrigger.current);
          }}
        >
          <Trash2Icon className="size-4" aria-hidden="true" />
          {deleteLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
