import type { ComponentType } from "react";

import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Link, type LinkProps } from "@/components/link";
import { cn } from "@/components/utils/cn";

const accessDeniedLabels = {
  accessDeniedTitle: "Access denied",
  accessDeniedDescription:
    "You don't have permission to access this area. Contact your administrator if you believe this is a mistake.",
  accessDeniedCta: "Home",
};
export type AccessDeniedLabels = typeof accessDeniedLabels;
export interface AccessDeniedPageProps {
  homeHref: string;
  labels?: Partial<AccessDeniedLabels>;
  className?: string;
  linkComponent?: ComponentType<LinkProps>;
}
export function AccessDeniedPage({
  homeHref,
  labels: overrides,
  className,
  linkComponent: PageLink = Link,
}: AccessDeniedPageProps) {
  const labels = { ...accessDeniedLabels, ...overrides };
  return (
    <main
      className={cn(
        "grid min-h-svh grid-rows-[1fr_auto_1fr] justify-items-center gap-6 bg-background px-4 py-10 text-foreground",
        className,
      )}
    >
      <PageBreadcrumb
        className="self-start"
        backLink={
          <BreadcrumbLink linkComponent={PageLink} href={homeHref}>
            {labels.accessDeniedCta}
          </BreadcrumbLink>
        }
      >
        <h1 className="text-2xl font-bold">{labels.accessDeniedTitle}</h1>
      </PageBreadcrumb>
      <div className="grid gap-6 text-center">
        <p className="text-6xl font-bold text-muted-foreground">403</p>
        <p className="mx-auto max-w-md text-muted-foreground">{labels.accessDeniedDescription}</p>
      </div>
    </main>
  );
}
