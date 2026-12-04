import { ChevronRightIcon } from "lucide-react";
import type { ComponentType } from "react";

import { Link, type LinkProps } from "@/components/link";
import { cn } from "@/components/utils/cn";

export interface Crumb {
  label: string;
  href: string;
}

export interface BreadcrumbProps {
  homeLabel: string;
  homeHref?: string;
  label?: string;
  linkComponent?: ComponentType<LinkProps>;
  items: Crumb[];
  inline?: boolean;
  className?: string;
}

export function Breadcrumb({
  homeLabel,
  homeHref = "/",
  label = "Breadcrumb",
  linkComponent: LinkComponent = Link,
  items,
  inline = false,
  className,
}: BreadcrumbProps) {
  const all: Crumb[] = [{ label: homeLabel, href: homeHref }, ...items];

  return (
    <nav
      aria-label={label}
      className={cn(!inline && "mx-auto max-w-7xl px-5 pt-24 sm:px-8 md:pt-28 lg:px-12", className)}
    >
      <ol
        className={cn(
          "flex flex-wrap items-center gap-1 text-sm text-muted-foreground",
          inline && "gap-2",
        )}
      >
        {all.map((crumb, i) => {
          const isLast = i === all.length - 1;
          return (
            <li
              key={crumb.href}
              className={cn("flex items-center gap-1", inline && "max-w-full gap-2 wrap-anywhere")}
            >
              {isLast ? (
                <span
                  className={inline ? undefined : "font-medium text-foreground"}
                  aria-current="page"
                >
                  {crumb.label}
                </span>
              ) : (
                <>
                  <LinkComponent
                    href={crumb.href}
                    aria-current={inline ? false : undefined}
                    className="rounded-sm transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                  >
                    {crumb.label}
                  </LinkComponent>
                  <ChevronRightIcon
                    className={inline ? "size-3 shrink-0" : "size-4"}
                    aria-hidden="true"
                  />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
