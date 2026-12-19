"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Trash2Icon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { Button, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { IconTooltip } from "@/components/icon-tooltip";
import type { MultilingualSelection } from "@/components/layouts/multilingual-layout";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { editorInvalidClass } from "@/components/utils/editor-form";

export const editorLocales = (
  locales: readonly { code: string; name: string }[],
  baseLocale: string,
) =>
  locales.some((locale) => locale.code === baseLocale)
    ? locales
    : [{ code: baseLocale, name: baseLocale }, ...locales];

export function useMenuLanguages(
  locales: readonly { code: string; name: string }[],
  baseLocale: string,
) {
  const [selection, setSelection] = useState<MultilingualSelection>({ active: baseLocale });
  const baseVisible = selection.active === baseLocale || selection.pinned === baseLocale;
  return {
    tabs: {
      locales: editorLocales(locales, baseLocale),
      value: selection,
      onValueChange: setSelection,
    },
    baseVisible,
    showBase: () => {
      if (!baseVisible) setSelection({ ...selection, active: baseLocale });
    },
  };
}

export const field = cn(
  "min-h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm",
  editorInvalidClass,
);
export const button = buttonStyles("secondary");
export const outlineButton = buttonStyles("outline");
export const primary = buttonStyles("primary");
export const page = "mx-auto w-full max-w-5xl space-y-6 px-4 py-8 text-foreground";
export const iconButton = buttonStyles("outline", "icon");
export function ErrorMessage({ message }: { message?: string }) {
  return message ? <ErrorBadge>{message}</ErrorBadge> : null;
}

export function MenuConfirmation({
  open,
  title,
  description,
  confirm,
  destructive = false,
  cancel,
  pending,
  confirmDisabled = false,
  error,
  children,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirm: string;
  destructive?: boolean;
  cancel: string;
  pending: boolean;
  confirmDisabled?: boolean;
  error?: string;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value && !pending) onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup
          initialFocus={cancelRef}
          className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-2xl border border-border bg-popover p-6 text-popover-foreground shadow-xl"
        >
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="text-sm text-muted-foreground">
            {description}
          </Dialog.Description>
          <ErrorMessage message={error} />
          {children}
          <div className="flex flex-wrap justify-end gap-2">
            <Button ref={cancelRef} disabled={pending} onClick={onCancel}>
              {cancel}
            </Button>
            <Button
              variant={destructive ? "destructive" : "primary"}
              disabled={pending || confirmDisabled}
              onClick={onConfirm}
            >
              {confirm}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function DeleteControl({
  label,
  confirm,
  cancel,
  closeLabel,
  errorMessage,
  onDelete,
  onDone,
  disabled = false,
}: {
  label: string;
  confirm: string;
  cancel: string;
  closeLabel?: string;
  errorMessage: string;
  onDelete: () => Promise<void>;
  onDone?: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const lock = useRef(false);
  return (
    <Dialog.Root open={open} onOpenChange={(value) => !pending && setOpen(value)}>
      <IconTooltip label={label}>
        <Dialog.Trigger
          className={buttonStyles("destructive", "icon")}
          disabled={disabled || pending}
          aria-label={label}
        >
          <Trash2Icon aria-hidden="true" className="size-4 shrink-0" />
        </Dialog.Trigger>
      </IconTooltip>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 scroll-py-32 space-y-5 overflow-y-auto rounded-2xl border border-border bg-popover px-6 text-popover-foreground shadow-xl">
          <div
            data-dialog-header
            className="sticky top-0 z-20 -mx-6 mb-0 flex items-start justify-between gap-3 bg-popover px-6 pt-5 pb-2 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
              {label}
            </Dialog.Title>
            <DialogCloseButton label={closeLabel ?? cancel} disabled={pending} />
          </div>
          <Dialog.Description className="text-sm text-muted-foreground">
            {confirm}?
          </Dialog.Description>
          {error ? <ErrorMessage message={errorMessage} /> : null}
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-popover px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-popover/80"
          >
            <Dialog.Close className={outlineButton} disabled={pending}>
              {cancel}
            </Dialog.Close>
            <Button
              variant="destructive"
              disabled={disabled || pending}
              onClick={() => {
                if (disabled || lock.current) return;
                lock.current = true;
                setPending(true);
                setError(false);
                void onDelete()
                  .then(() => {
                    setOpen(false);
                    onDone?.();
                  })
                  .catch(() => setError(true))
                  .finally(() => {
                    lock.current = false;
                    setPending(false);
                  });
              }}
            >
              {confirm}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
