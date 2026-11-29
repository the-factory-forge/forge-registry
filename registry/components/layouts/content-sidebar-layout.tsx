"use client";

import { PanelRightIcon, type LucideIcon } from "lucide-react";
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

export type ContentSidebarToggleProps = Omit<
  ButtonProps,
  "children" | "variant" | "size" | "aria-label" | "aria-expanded" | "onClick"
> & {
  icon?: LucideIcon;
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ContentSidebarToggle({
  icon: Icon = PanelRightIcon,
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
        <Icon className="shrink-0" aria-hidden="true" />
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

/** Place the header and layout in the same detail container so their columns align. */
export const contentSidebarDetailClass =
  "@container/sidebar-detail [--sidebar-host-offset:var(--intranet-top-offset,0rem)]";
export const contentSidebarBelowHeaderClass =
  "[--intranet-top-offset:calc(var(--sidebar-host-offset)+3rem)]";

export interface ContentSidebarHeaderProps {
  children: ReactNode;
  toggle?: ContentSidebarToggleProps;
}

export function ContentSidebarHeader({ children, toggle }: ContentSidebarHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center gap-2",
        toggle &&
          "@min-[64rem]/sidebar-detail:pointer-events-none @min-[64rem]/sidebar-detail:sticky @min-[64rem]/sidebar-detail:top-(--sidebar-host-offset) @min-[64rem]/sidebar-detail:z-20 print:static @min-[64rem]/sidebar-detail:[&>*]:pointer-events-auto @min-[64rem]/sidebar-detail:[&>*]:bg-background @min-[64rem]/sidebar-detail:supports-backdrop-filter:[&>*]:bg-background/80 @min-[64rem]/sidebar-detail:supports-backdrop-filter:[&>*]:backdrop-blur-sm",
      )}
    >
      <div className="contents min-w-0 flex-1 flex-wrap items-center gap-2 self-stretch @min-[64rem]/sidebar-detail:flex">
        {children}
      </div>
      {toggle && (
        <div
          className={cn(
            "flex shrink-0 justify-end print:hidden",
            toggle.open &&
              "@min-[64rem]/sidebar-detail:ms-4 @min-[64rem]/sidebar-detail:w-[22rem] @min-[64rem]/sidebar-detail:self-start",
          )}
        >
          <ContentSidebarToggle {...toggle} />
        </div>
      )}
    </header>
  );
}

export const contentSidebarCardClass =
  "rounded-xl border border-border bg-card px-4 pb-4 text-card-foreground @min-[64rem]/content-sidebar:max-h-[calc(100dvh-var(--intranet-top-offset,0rem)-2rem)] @min-[64rem]/content-sidebar:overflow-y-auto";
export const contentSidebarHeadingClass =
  "sticky top-[var(--sidebar-host-offset,0rem)] z-10 bg-card text-sm font-semibold @min-[64rem]/content-sidebar:top-0 supports-backdrop-filter:bg-card/60 supports-backdrop-filter:backdrop-blur-sm";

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
