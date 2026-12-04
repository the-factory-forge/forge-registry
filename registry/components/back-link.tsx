import { ArrowLeftIcon } from "lucide-react";
import { useId, type ComponentType, type ReactNode } from "react";

import { buttonStyles } from "@/components/buttons";
import { Link, type LinkProps } from "@/components/link";
import { cn } from "@/components/utils/cn";

export const backLinkClass = cn(
  buttonStyles("secondary"),
  "group/back-link min-h-10 w-fit max-w-full rounded-xl px-2 hover:bg-primary/5 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:px-3 md:min-h-10 aria-disabled:[&_svg]:translate-none",
);

export function BackArrow() {
  return (
    <ArrowLeftIcon
      aria-hidden="true"
      className="size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover/back-link:-translate-x-0.5 motion-safe:group-focus-visible/back-link:-translate-x-0.5"
    />
  );
}

export interface BackLinkProps extends LinkProps {
  linkComponent?: ComponentType<LinkProps>;
}

export const breadcrumbLinkClass =
  "inline-flex min-h-10 max-w-full items-center rounded-sm px-1 text-start text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring";

export type BreadcrumbLinkProps = BackLinkProps;

export function BreadcrumbLink({
  linkComponent: HostLink = Link,
  className,
  ...props
}: BreadcrumbLinkProps) {
  return (
    <HostLink aria-current={false} {...props} className={cn(breadcrumbLinkClass, className)} />
  );
}

export function BackLink({
  linkComponent: HostLink = Link,
  children,
  className,
  ...props
}: BackLinkProps) {
  return (
    <HostLink aria-current={false} {...props} className={cn(backLinkClass, className)}>
      <BackArrow />
      {children}
    </HostLink>
  );
}

export function BreadcrumbSlash() {
  return (
    <span aria-hidden="true" className="shrink-0 font-normal text-muted-foreground">
      /
    </span>
  );
}

/** Pairs a page's existing return control with its current heading. */
export function PageBreadcrumb({
  backLink,
  children,
  className,
}: {
  backLink: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const parentId = `factory-breadcrumb-parent-${useId()}`;
  if (!backLink) return <>{children}</>;
  return (
    <nav aria-labelledby={parentId} className={cn("max-w-full min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-2 text-start text-sm">
        <li className="flex max-w-[clamp(8rem,50%,14rem)] min-w-0 shrink-0 items-center gap-2 wrap-anywhere">
          <span id={parentId} className="flex min-w-0 [&_a]:px-1 [&_button]:px-1">
            {backLink}
          </span>
          <BreadcrumbSlash />
        </li>
        <li
          aria-current="page"
          className="min-w-0 wrap-anywhere [&>:is(h1,h2,p)]:text-sm [&>:is(h1,h2,p)]:font-bold"
        >
          {children}
        </li>
      </ol>
    </nav>
  );
}
