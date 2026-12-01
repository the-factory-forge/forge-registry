"use client";
import type { ReactNode } from "react";

import { Button } from "@/components/buttons";
import { cn } from "@/components/utils/cn";

export const statusBadgeClass =
  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 align-middle text-xs font-medium";

export interface StatusToggleProps {
  pressed: boolean;
  label: string;
  children: ReactNode;
  onPressedChange: (pressed: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function StatusToggle({
  pressed,
  label,
  children,
  onPressedChange,
  disabled,
  className,
}: StatusToggleProps) {
  return (
    <Button
      variant="plain"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        statusBadgeClass,
        "relative ps-1 transition-opacity after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 md:after:h-8",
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
    </Button>
  );
}
