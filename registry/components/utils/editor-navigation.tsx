"use client";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useRef } from "react";

import { Button, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";

export interface EditorNavigationProps {
  /** Host router reports a blocked transition for the existing leave dialog to resolve. */
  blockedNavigation?: { proceed: () => void; reset: () => void };
  /** Host routers use this state to guard history and other route changes. */
  onNavigationStateChange?: (state: { dirty: boolean; pending: boolean }) => void;
}

export function EditorLeaveDialog({
  open,
  pending,
  labels,
  feedback,
  saveLabel,
  onCancel,
  onDiscard,
  onSave,
  title,
  description,
  discardLabel,
}: {
  open: boolean;
  pending: boolean;
  labels: {
    unsavedTitle: string;
    unsavedDescription: string;
    discardChanges: string;
    cancel: string;
    close?: string;
    pending: string;
  };
  feedback?: { message: string; error?: boolean };
  saveLabel?: string;
  title?: string;
  description?: string;
  discardLabel?: string;
  onCancel: () => void;
  onDiscard: () => void;
  onSave?: () => void;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Popup
          className={cn(
            "rounded-xl border border-border bg-card p-6 text-card-foreground",
            "fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 scroll-py-32 space-y-5 overflow-y-auto py-0 shadow-xl",
          )}
        >
          <div
            data-dialog-header
            className="sticky top-0 z-20 -mx-6 mb-0 flex items-start justify-between gap-3 bg-card px-6 pt-5 pb-2 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
          >
            <Dialog.Title className="min-w-0 flex-1 font-semibold break-words">
              {title ?? labels.unsavedTitle}
            </Dialog.Title>
            <DialogCloseButton label={labels.close ?? labels.cancel} disabled={pending} />
          </div>
          <Dialog.Description className="text-sm text-muted-foreground">
            {description ?? labels.unsavedDescription}
          </Dialog.Description>
          {feedback?.error ? (
            <ErrorBadge>{feedback.message}</ErrorBadge>
          ) : (
            feedback?.message && (
              <output className="block text-sm text-muted-foreground">{feedback.message}</output>
            )
          )}
          <div
            data-dialog-footer
            className="sticky bottom-0 z-10 -mx-6 flex flex-wrap justify-end gap-2 bg-card px-6 pt-0 pb-5 backdrop-blur-sm supports-[backdrop-filter]:bg-card/80"
          >
            {!onSave && (
              <Dialog.Close className={buttonStyles()} disabled={pending}>
                {labels.cancel}
              </Dialog.Close>
            )}
            <Button variant="destructive" disabled={pending} onClick={onDiscard}>
              {discardLabel ?? labels.discardChanges}
            </Button>
            {onSave && (
              <Button variant="primary" disabled={pending} onClick={onSave}>
                {pending ? labels.pending : saveLabel}
              </Button>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Protect unsaved edits and clear the guard before resuming a confirmed transition. */
export function useEditorNavigation(
  dirty: boolean,
  pending: boolean,
  onNavigationStateChange: EditorNavigationProps["onNavigationStateChange"],
) {
  const active = useRef(false);
  const state = useRef({ dirty: false, pending: false });
  useEffect(() => {
    state.current = { dirty, pending };
    onNavigationStateChange?.(state.current);
    return () => onNavigationStateChange?.({ dirty: false, pending: false });
  }, [dirty, pending, onNavigationStateChange]);
  useEffect(() => {
    active.current = true;
    const unload = (event: BeforeUnloadEvent) => {
      if (state.current.dirty || state.current.pending) {
        event.preventDefault();
        // oxlint-disable-next-line typescript/no-deprecated -- Preserve the unsaved-draft warning in legacy browsers.
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => {
      active.current = false;
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  return {
    resume: (next: () => void) => {
      if (!active.current) return;
      // Clear before calling the host so a confirmed move never warns twice.
      state.current = { dirty: false, pending: false };
      onNavigationStateChange?.(state.current);
      next();
    },
  };
}
