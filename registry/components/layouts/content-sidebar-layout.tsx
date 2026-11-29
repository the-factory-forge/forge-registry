"use client";

import { PanelRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button, type ButtonProps } from "@/components/buttons";
import { IconTooltip } from "@/components/icon-tooltip";
import { cn } from "@/components/utils/cn";
import { useViewPreference } from "@/components/utils/view-preference";

export function useContentSidebarPreference(key: string | undefined, defaultOpen: boolean) {
  const [choice, saveChoice] = useViewPreference(key, "default", ["open", "closed"]);
  const open = choice === "default" ? defaultOpen : choice === "open";
  return [open, (next: boolean) => saveChoice(next ? "open" : "closed")] as const;
}

type ContentSidebarToggleProps = Omit<
  ButtonProps,
  "children" | "variant" | "size" | "aria-label" | "aria-expanded" | "onClick"
> & {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ContentSidebarToggle({
  label,
  open,
  onOpenChange,
  className,
  ...props
}: ContentSidebarToggleProps) {
  return (
    <IconTooltip label={label} disabled={open}>
      <Button
        {...props}
        variant={open ? "primary" : "outline"}
        aria-label={label}
        aria-expanded={open}
        className={cn("gap-0 px-2.75 md:px-1.75", open && "border border-primary", className)}
        onClick={() => onOpenChange(!open)}
      >
        <PanelRightIcon className="shrink-0" aria-hidden="true" />
        <span
          aria-hidden="true"
          className={cn(
            "grid motion-safe:transition-[grid-template-columns] motion-safe:duration-150",
            open ? "grid-cols-[1fr] ease-out" : "grid-cols-[0fr] ease-in",
          )}
        >
          <span className="min-w-0 overflow-hidden whitespace-nowrap">
            <span className="ps-2">{label}</span>
          </span>
        </span>
      </Button>
    </IconTooltip>
  );
}

export interface ContentSidebarLayoutProps {
  defaultOpen?: boolean;
  preferenceKey?: string;
  renderHeader?: (open: boolean, setOpen: (open: boolean) => void) => ReactNode;
  children: ReactNode;
  toolbar?: ReactNode;
  sidebar?: ReactNode;
  className?: string;
}

/** The host supplies --intranet-top-offset when a header covers the viewport. */
export function ContentSidebarLayout({
  children,
  toolbar,
  sidebar: panel,
  className,
  defaultOpen = true,
  preferenceKey,
  renderHeader,
}: ContentSidebarLayoutProps) {
  const [open, setOpen] = useContentSidebarPreference(preferenceKey, defaultOpen);
  const sidebar = open && panel;
  return (
    <>
      {renderHeader?.(open, setOpen)}
      <div
        className={cn(
          "@container/content-sidebar grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6",
          className,
        )}
      >
        {(toolbar || sidebar) && (
          <div
            className={cn(
              "flex min-w-0 flex-col gap-6",
              sidebar &&
                "@min-[64rem]/content-sidebar:sticky @min-[64rem]/content-sidebar:top-[calc(var(--intranet-top-offset,0rem)+1rem)] @min-[64rem]/content-sidebar:col-start-2 @min-[64rem]/content-sidebar:row-start-1 @min-[64rem]/content-sidebar:max-h-[calc(100dvh-var(--intranet-top-offset,0rem)-2rem)] @min-[64rem]/content-sidebar:w-[22rem] @min-[64rem]/content-sidebar:self-start",
            )}
          >
            {toolbar && <div className="shrink-0">{toolbar}</div>}
            {sidebar && (
              <div className="min-w-0 @min-[64rem]/content-sidebar:min-h-0 @min-[64rem]/content-sidebar:overflow-y-auto">
                {sidebar}
              </div>
            )}
          </div>
        )}
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
