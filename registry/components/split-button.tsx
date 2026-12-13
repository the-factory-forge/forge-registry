"use client";

import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Button, buttonStyles, type ButtonProps } from "@/components/buttons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/dropdown-menu";
import { IconTooltip } from "@/components/icon-tooltip";
import { cn } from "@/components/utils/cn";

export type SplitButtonProps = Omit<ButtonProps, "variant" | "size"> & {
  menuLabel: string;
  menu: ReactNode;
  menuFinalFocus?: ComponentProps<typeof DropdownMenuContent>["finalFocus"];
};

export function SplitButton({
  className,
  disabled,
  menuLabel,
  menu,
  menuFinalFocus,
  ...primaryProps
}: SplitButtonProps) {
  return (
    <div className={cn("inline-flex", className)}>
      <Button
        {...primaryProps}
        variant="primary"
        disabled={disabled}
        className="rounded-e-none focus-visible:z-10"
      />
      <DropdownMenu modal={false}>
        <IconTooltip label={menuLabel} disabled={disabled}>
          <DropdownMenuTrigger
            type="button"
            aria-label={menuLabel}
            disabled={disabled}
            className={cn(
              buttonStyles("primary", "icon"),
              "rounded-s-none border-s border-primary-foreground/30 data-popup-open:bg-primary/80",
            )}
          >
            <ChevronDownIcon aria-hidden="true" className="shrink-0" />
          </DropdownMenuTrigger>
        </IconTooltip>
        <DropdownMenuContent
          align="end"
          className="w-max max-w-(--available-width) motion-reduce:animate-none!"
          finalFocus={menuFinalFocus}
        >
          {menu}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
