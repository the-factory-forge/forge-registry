"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from "react";

import { CopyButton } from "@/components/copy-button";

export interface SlugLinkLabels {
  openInNewTab?: string;
  copyLink?: string;
  linkCopied?: string;
  copyLinkError?: string;
}

export const editorActionsClass =
  "sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm supports-[backdrop-filter]:bg-background/80";
export const editorInvalidClass =
  "aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive aria-invalid:focus-visible:outline-destructive";

const subscribeHost = () => () => {};

/** Show the host's public route as the slug changes, after hydration reveals the hostname. */
export function SlugInput({
  publicPath,
  linkLabels,
  ...input
}: ComponentProps<"input"> & { publicPath?: string; linkLabels?: SlugLinkLabels }) {
  const host = useSyncExternalStore(
    subscribeHost,
    () => window.location.host,
    () => "",
  );
  const url = host && publicPath?.startsWith("/") ? `https://${host}${publicPath}` : undefined;
  const hintId = url ? `${input.id}-url` : undefined;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-0.5">
      <input
        {...input}
        aria-describedby={
          [input["aria-describedby"], hintId].filter(Boolean).join(" ") || undefined
        }
      />
      {url && (
        <span className="group/slug-url flex w-fit max-w-full items-start gap-1 text-xs font-normal text-muted-foreground">
          <a
            id={hintId}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={linkLabels?.openInNewTab ?? "Opens in a new tab"}
            className="min-w-0 truncate rounded-sm py-1 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {url}
          </a>
          <CopyButton
            value={url}
            label={linkLabels?.copyLink ?? "Copy link"}
            copiedLabel={linkLabels?.linkCopied ?? "Link copied."}
            errorLabel={
              linkLabels?.copyLinkError ??
              "Could not copy the link. Select the URL and copy it manually."
            }
            className="group-focus-within/slug-url:opacity-100 group-hover/slug-url:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:size-6"
          />
        </span>
      )}
    </div>
  );
}

/** Keep field feedback and focus consistent across standalone plugin editors. */
export function useEditorValidation() {
  const formRef = useRef<HTMLFormElement>(null);
  const [issues, setIssues] = useState<Partial<Record<string, string>>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Wait for the editor to reveal an invalid translation before moving focus.
    const frame = requestAnimationFrame(() => {
      const field = Array.from(
        formRef.current?.querySelectorAll<HTMLElement>('[aria-invalid="true"]') ?? [],
      ).find((element) => element.getClientRects().length > 0);
      field?.scrollIntoView({ block: "center", behavior: "instant" });
      field?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [attempt]);

  function showIssues(next: Partial<Record<string, string>>) {
    setIssues(next);
    setAttempt((previous) => previous + 1);
  }

  function validate(extraIssues: Record<string, string> = {}) {
    const next = { ...extraIssues };
    for (const control of Array.from(formRef.current?.elements ?? [])) {
      if (
        (control instanceof HTMLInputElement ||
          control instanceof HTMLTextAreaElement ||
          control instanceof HTMLSelectElement) &&
        control.willValidate &&
        !control.validity.valid &&
        control.id
      ) {
        next[control.id] ??= control.validationMessage;
      }
    }
    showIssues(next);
    return Object.keys(next).length === 0;
  }

  function clear(key: string) {
    setIssues((previous) =>
      Object.fromEntries(
        Object.entries(previous).filter(([name]) => name !== key && !name.startsWith(`${key}.`)),
      ),
    );
  }

  function field(id: string) {
    return {
      id,
      "aria-invalid": Boolean(issues[id]),
      "aria-describedby": issues[id] ? `${id}-error` : undefined,
    };
  }

  function message(id: string) {
    return issues[id] ? (
      <span id={`${id}-error`} role="alert" className="block text-sm font-normal text-destructive">
        {issues[id]}
      </span>
    ) : null;
  }

  return { formRef, issues, setIssues: showIssues, validate, clear, field, message };
}
