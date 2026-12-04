import type { ReactNode } from "react";

import { Breadcrumb, type BreadcrumbProps } from "@/components/breadcrumb";
import { cn } from "@/components/utils/cn";

export interface ChildHeaderProps {
  breadcrumb?: Omit<BreadcrumbProps, "inline">;
  actions?: ReactNode;
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  metadata?: ReactNode;
  className?: string;
}

export function ChildHeader({
  breadcrumb,
  actions,
  leading,
  title,
  subtitle,
  metadata,
  className,
}: ChildHeaderProps) {
  return (
    <header className={cn("min-w-0 space-y-5 border-b border-border pb-5", className)}>
      {(breadcrumb || actions) && (
        <div className="flex flex-wrap items-center gap-2">
          {breadcrumb && (
            <div className="min-w-0 flex-1 basis-48">
              <Breadcrumb {...breadcrumb} inline />
            </div>
          )}
          {actions && (
            <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-2">
              {actions}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex max-w-full min-w-0 basis-full items-center gap-4 sm:basis-auto">
          {leading}
          <div className="min-w-0 space-y-2">
            <h1 className="text-xl font-semibold wrap-anywhere sm:text-2xl">{title}</h1>
            {subtitle && (
              <div className="text-sm wrap-anywhere text-muted-foreground">{subtitle}</div>
            )}
          </div>
        </div>
        {metadata && (
          <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm font-medium wrap-anywhere">
            {metadata}
          </div>
        )}
      </div>
    </header>
  );
}
