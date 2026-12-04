"use client";
import { LoaderCircleIcon, RefreshCwIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { Button } from "@/components/buttons";
import { cn } from "@/components/utils/cn";

export const statusBadgeClass =
  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 align-middle text-xs font-medium";

export const statusBadgeTargetClass =
  "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 md:after:h-8";

export const tableStatusBadgeClass = cn(
  statusBadgeClass,
  "shrink-0 before:size-1.5 before:shrink-0 before:rounded-full before:bg-current",
);

const tones = {
  neutral: {
    background: "bg-status-not-started",
    foreground: "text-status-not-started-foreground",
  },
  pending: { background: "bg-status-pending", foreground: "text-status-pending-foreground" },
  success: { background: "bg-status-success", foreground: "text-status-success-foreground" },
  error: { background: "bg-status-canceled", foreground: "text-status-canceled-foreground" },
  info: { background: "bg-status-info", foreground: "text-status-info-foreground" },
} as const;

export type StatusTone = keyof typeof tones;

export function statusBadgeColors(tone: StatusTone) {
  return cn(tones[tone].background, tones[tone].foreground);
}

const feedbackBadgeClass = cn(
  statusBadgeClass,
  "w-fit max-w-full min-w-0 text-start wrap-anywhere whitespace-normal",
);

export function LoadingBadge({ label, className }: { label: string; className?: string }) {
  return (
    <output className={cn(feedbackBadgeClass, statusBadgeColors("neutral"), className)}>
      <LoaderCircleIcon aria-hidden="true" className="size-3 shrink-0 motion-safe:animate-spin" />
      {label}
    </output>
  );
}

export function ErrorBadge({
  children,
  className,
  polite = false,
}: {
  children: ReactNode;
  className?: string;
  polite?: boolean;
}) {
  const Tag = polite ? "output" : "span";
  return (
    <Tag
      role={polite ? undefined : "alert"}
      className={cn(feedbackBadgeClass, statusBadgeColors("error"), className)}
    >
      <RefreshCwIcon aria-hidden="true" className="size-3 shrink-0" />
      <span className="min-w-0">{children}</span>
    </Tag>
  );
}

export interface StatusBadgeProps {
  children: ReactNode;
  tone?: StatusTone;
  withDot?: boolean;
  className?: string;
}

export function StatusBadge({ children, tone = "neutral", withDot, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        withDot ? tableStatusBadgeClass : statusBadgeClass,
        statusBadgeColors(tone),
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface StatusCountProps {
  count: number;
  className?: string;
}

export function StatusCount({ count, className }: StatusCountProps) {
  return <StatusBadge className={cn("tabular-nums", className)}>{count}</StatusBadge>;
}

export interface StatusDotProps {
  tone: StatusTone;
  label?: string;
  className?: string;
}

export function StatusDot({ tone, label, className }: StatusDotProps) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full bg-current",
        tones[tone].foreground,
        className,
      )}
    />
  );
}

export interface StatusToggleProps {
  pressed: boolean;
  label: string;
  description?: string;
  children: ReactNode;
  onPressedChange: (pressed: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function StatusToggle({
  pressed,
  label,
  description,
  children,
  onPressedChange,
  disabled,
  className,
}: StatusToggleProps) {
  const descriptionId = `factory-status-toggle-${useId()}`;
  return (
    <Button
      variant="plain"
      aria-label={label}
      aria-describedby={description ? descriptionId : undefined}
      title={description}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        statusBadgeClass,
        statusBadgeTargetClass,
        "ps-1 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex h-3 w-5 shrink-0 items-center rounded-full bg-current/20 px-0.5",
          pressed && "justify-end",
        )}
      >
        <span className="size-2 rounded-full bg-current" />
      </span>
      {children}
      {description && (
        <span id={descriptionId} className="sr-only">
          {description}
        </span>
      )}
    </Button>
  );
}
