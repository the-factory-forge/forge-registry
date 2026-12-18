"use client";
import { Dialog } from "@base-ui/react/dialog";
import { Toast } from "@base-ui/react/toast";
import { Trash2Icon } from "lucide-react";
import { createContext, useContext, useRef, useState } from "react";

import { useActionToast, type ActionToastData } from "@/components/action-toast";
import { buttonStyles, Button } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { useLoadingActivity } from "@/components/loading-indicator";
import type { BlogsLabels } from "@/components/plugins/blogs/labels";
import { ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { cn } from "@/components/utils/cn";
import { editorInvalidClass } from "@/components/utils/editor-form";
import {
  buttonClass,
  primaryClass,
  outlineButtonClass,
  iconButtonClass,
} from "@/components/utils/table-controls";
import { useActionLifetime } from "@/components/utils/use-optimistic-action";

export { buttonClass, primaryClass, outlineButtonClass, iconButtonClass };
export const inputClass = cn(
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm",
  editorInvalidClass,
);
export const cardClass = "rounded-xl border border-border bg-card p-6 text-card-foreground";
export { tablePageClass as pageClass } from "@/components/utils/table-styles";
export function errorMessage(error: unknown, labels: BlogsLabels) {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  return [
    "HISTORY_CONFIRMATION_REQUIRED",
    "AUTHOR_REQUIRED",
    "INVALID",
    "CONFLICT",
    "FORBIDDEN",
    "NOT_FOUND",
    "IN_USE",
    "STORAGE",
    "STORAGE_NOT_CONFIGURED",
  ].includes(code)
    ? labels[code as "INVALID"]
    : labels.error;
}
export function Feedback({ message, error = false }: { message?: string; error?: boolean }) {
  if (error && message) return <ErrorBadge>{message}</ErrorBadge>;
  return message ? (
    <output className="block text-sm text-muted-foreground">{message}</output>
  ) : null;
}
/** Private operation owner; replacing it invalidates completions without resetting editor inputs. */
export const BlogEditorClient = createContext<unknown>(null);

export function useBlogAction(labels: BlogsLabels) {
  const owner = useContext(BlogEditorClient);
  const lifetime = useActionLifetime(owner);
  const scope = lifetime.identity;
  const lock = useRef<typeof scope | null>(null);
  const request = useRef<{ scope: typeof scope; key: string; id: string } | null>(null);
  const current = lifetime.isCurrent;
  const notify = useActionToast();
  const { add } = Toast.useToastManager<ActionToastData>();
  const [state, setState] = useState<{
    scope: typeof scope;
    pending: boolean;
    key?: string;
    feedback?: { message: string; error?: boolean };
  }>({ scope, pending: false });
  useLoadingActivity(state.scope === scope && state.pending);
  async function run<T>(
    key: string,
    action: (requestId: string) => Promise<T>,
    success?: string,
    accept?: (result: T) => void,
    errorToast?: { description: string; aboveDialog: boolean },
  ): Promise<T | undefined> {
    if (!current() || lock.current === scope) return;
    lock.current = scope;
    setState({ scope, key, pending: true });
    if (request.current?.scope !== scope || request.current.key !== key)
      request.current = { scope, key, id: crypto.randomUUID() };
    let result: T;
    try {
      const id = request.current.id;
      result = await action(id);
    } catch (error) {
      if (!current()) return;
      const message = errorMessage(error, labels);
      if (
        errorToast ||
        (!key.startsWith("refresh-") &&
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "STORAGE_NOT_CONFIGURED")
      ) {
        add({
          title: message,
          description: errorToast?.description,
          type: "error",
          data: { aboveDialog: errorToast?.aboveDialog },
        });
      } else {
        setState({ scope, key, pending: false, feedback: { message, error: true } });
      }
      return undefined;
    } finally {
      if (lock.current === scope) lock.current = null;
      if (current())
        setState((previous) =>
          previous.scope === scope ? { ...previous, pending: false } : previous,
        );
    }
    if (!current()) return;
    request.current = null;
    if (success) notify(success);
    accept?.(result);
    return result;
  }
  return {
    scope,
    isCurrent: current,
    pending: state.scope === scope && state.pending,
    key: state.scope === scope ? state.key : undefined,
    feedback: state.scope === scope ? state.feedback : undefined,
    clearFeedback: () =>
      setState((previous) =>
        previous.scope === scope ? { ...previous, feedback: undefined } : previous,
      ),
    run,
  };
}
export function ConfirmDelete<T>({
  labels,
  title,
  description,
  onDelete,
  onDeleted,
  disabled = false,
  label,
  visibleLabel,
  onClose,
  finalFocus,
}: {
  labels: BlogsLabels;
  title: string;
  description: string;
  onDelete: (requestId: string) => Promise<T>;
  onDeleted?: (result: T) => void;
  disabled?: boolean;
  label: string;
  visibleLabel?: string;
  onClose?: () => void;
  finalFocus?: Dialog.Popup.Props["finalFocus"];
}) {
  const action = useBlogAction(labels);
  const [open, setOpen] = useState(!!onClose);
  const [scope, setScope] = useState(action.scope);
  if (scope !== action.scope) {
    setScope(action.scope);
    setOpen(false);
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!action.pending) {
          setOpen(next);
          if (!next) onClose?.();
        }
      }}
    >
      {!onClose && (
        <IconTooltip label={visibleLabel ? undefined : label}>
          <Dialog.Trigger
            className={buttonStyles("destructive", visibleLabel ? "default" : "icon")}
            aria-label={label}
            disabled={disabled}
          >
            <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
            {visibleLabel}
          </Dialog.Trigger>
        </IconTooltip>
      )}
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup
          finalFocus={finalFocus}
          className={cn(
            cardClass,
            "fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 scroll-py-32 space-y-5 overflow-y-auto py-0 shadow-xl",
          )}
        >
          <div
            data-dialog-header
            className="sticky top-0 z-20 -mx-6 mb-0 flex items-start justify-between gap-3 bg-card px-6 pt-5 pb-2 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
          >
            <Dialog.Title className="min-w-0 flex-1 text-lg font-semibold break-words">
              {title}
            </Dialog.Title>
            <DialogCloseButton label={labels.close ?? labels.cancel} disabled={action.pending} />
          </div>
          <Dialog.Description className="mb-0 text-sm text-muted-foreground">
            {description}
          </Dialog.Description>
          <div className="flex min-h-5 items-start">
            <Feedback {...action.feedback} />
          </div>
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-card px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
          >
            <Dialog.Close className={outlineButtonClass} disabled={action.pending}>
              {labels.cancel}
            </Dialog.Close>
            <Button
              variant="destructive"
              disabled={disabled || action.pending}
              onClick={() =>
                void action.run("delete", onDelete, undefined, (result) => {
                  setOpen(false);
                  onClose?.();
                  onDeleted?.(result);
                })
              }
            >
              {action.pending ? labels.pending : labels.confirmDelete}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Pagination({
  page,
  total,
  pageSize,
  onPageChange,
  labels,
  disabled = false,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  labels: BlogsLabels;
  disabled?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <TablePagination
      summary={`${total} ${labels.totalItems}`}
      page={page}
      pageCount={pages}
      label={labels.pageLabel(page, pages)}
      previousLabel={labels.previous}
      nextLabel={labels.next}
      previousDisabled={page <= 1}
      nextDisabled={page >= pages}
      disabled={disabled}
      onPrevious={() => onPageChange(page - 1)}
      onNext={() => onPageChange(page + 1)}
    />
  );
}

export const blogStatusClass = {
  published: "bg-status-success text-status-success-foreground",
  changed: "bg-status-pending text-status-pending-foreground",
  draft: "bg-status-not-started text-status-not-started-foreground",
};
