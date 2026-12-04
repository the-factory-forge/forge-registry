import type { ReactNode } from "react";

import { Breadcrumb, type BreadcrumbProps } from "@/components/breadcrumb";
import { cn } from "@/components/utils/cn";

export interface ChildHeaderProps {
  breadcrumb: Omit<BreadcrumbProps, "inline">;
  actions?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  className?: string;
}

export function ChildHeader({ breadcrumb, actions, title, subtitle, className }: ChildHeaderProps) {
  return (
    <header className={cn("min-w-0 space-y-5 border-b border-border pb-5", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <Breadcrumb {...breadcrumb} inline />
        </div>
        {actions && (
          <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            {actions}
          </div>
        )}
      </div>
      <div className="space-y-2">
        <h1 className="text-xl font-semibold wrap-anywhere sm:text-2xl">{title}</h1>
        {subtitle && <div className="text-sm wrap-anywhere text-muted-foreground">{subtitle}</div>}
      </div>
    </header>
  );
}
