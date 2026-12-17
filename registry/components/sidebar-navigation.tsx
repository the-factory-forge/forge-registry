"use client";
import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDownIcon } from "lucide-react";
import * as React from "react";

import { buttonStyles, Button, IconButton } from "@/components/buttons";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link } from "@/components/link";
import { cn } from "@/components/utils/cn";
import { itemIsActive } from "@/components/utils/intranet-sidebar-active";

export type SidebarLinkProps = React.ComponentProps<"a"> & { href: string };
type NavItemBase = {
  id: string;
  label: string;
  icon?: React.ReactNode;
  /** Non-interactive status or count, with its accessible description supplied by the host. */
  badge?: React.ReactNode;
  onNavigate?: () => void;
};
export type SidebarNavItem = NavItemBase &
  (
    | {
        href: string;
        /** A separate button beside the destination, also available in the mobile drawer. */
        action?: { label: string; icon: React.ReactNode; onClick: () => void };
        exact?: boolean;
        items?: never;
        collapsible?: never;
        onSelect?: never;
        active?: never;
      }
    | {
        items: SidebarNavItem[];
        collapsible?: boolean;
        href?: string;
        exact?: boolean;
        onSelect?: never;
        active?: never;
      }
    | {
        onSelect: () => void;
        active: boolean;
        href?: never;
        exact?: never;
        items?: never;
        collapsible?: never;
      }
  );

export interface SidebarNavGroup {
  id: string;
  label?: string;
  items: SidebarNavItem[];
  footer?: React.ReactNode | ((onNavigate: () => void) => React.ReactNode);
}

export interface SidebarNavigationProps {
  groups: SidebarNavGroup[];
  pathname?: string;
  linkComponent?: React.ComponentType<SidebarLinkProps>;
  onNavigate?: () => void;
  label?: string;
  labels?: { expand?: string; collapse?: string };
  className?: string;
}

const sidebarFocusClassName = "outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring";
export const sidebarNavItemClass = `relative flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-none border-l-2 border-transparent px-2 py-1.5 text-sm text-sidebar-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${sidebarFocusClassName}`;
export const sidebarNavActiveClass =
  "rounded-l-none border-sidebar-primary bg-sidebar-accent/40 font-semibold text-sidebar-primary";

function NestedNavigationList({ children }: { children: React.ReactNode }) {
  const listRef = React.useRef<HTMLUListElement>(null);
  const previousMarker = React.useRef<HTMLElement | undefined>(undefined);
  const animation = React.useRef<Animation | undefined>(undefined);

  React.useLayoutEffect(() => {
    const list = listRef.current;
    const marker = Array.from(
      list?.querySelectorAll<HTMLElement>('[data-sidebar-marker="active"]') ?? [],
    ).find((candidate) => candidate.closest("ul") === list);
    const previous = previousMarker.current;
    if (marker === previous) return;

    // Measure the moving marker before interrupting it on a rapid route change.
    const from = previous?.getBoundingClientRect();
    animation.current?.cancel();
    previousMarker.current = marker;
    if (!marker || !from?.height || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;

    const to = marker.getBoundingClientRect();
    if (!to.height) return;
    animation.current = marker.animate(
      [
        { transform: `translateY(${from.top - to.top}px) scaleY(${from.height / to.height})` },
        { transform: "none" },
      ],
      { duration: 200, easing: "ease-out" },
    );
  });

  return (
    <ul ref={listRef} className="ml-4 space-y-0.5 border-l border-sidebar-border px-2 py-1">
      {children}
    </ul>
  );
}

function NavigationItem({
  item,
  pathname,
  LinkComponent,
  closeMobile,
  labels,
  nested = false,
}: {
  item: SidebarNavItem;
  pathname: string;
  LinkComponent: React.ComponentType<SidebarLinkProps>;
  closeMobile: () => void;
  labels: { expand: string; collapse: string };
  nested?: boolean;
}) {
  const active = itemIsActive(item, pathname);
  const [expansion, setExpansion] = React.useState({ pathname, open: active });
  if (expansion.pathname !== pathname) setExpansion({ pathname, open: expansion.open || active });
  const expanded = expansion.open;
  const itemClasses = cn(
    nested && "-ml-[9px] w-[calc(100%+9px)] rounded-l-none bg-clip-padding pl-[17px]",
    active && sidebarNavActiveClass,
    nested && "border-transparent",
  );
  const childList = Boolean(item.items?.length) && (
    <NestedNavigationList>
      {item.items?.map((child) => (
        <NavigationItem
          key={child.id}
          item={child}
          nested
          pathname={pathname}
          LinkComponent={LinkComponent}
          closeMobile={closeMobile}
          labels={labels}
        />
      ))}
    </NestedNavigationList>
  );
  const label = (
    <>
      {item.icon && (
        <span className="shrink-0 [&>svg]:size-4" aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className="min-w-0 flex-1 text-left wrap-anywhere">{item.label}</span>
      {item.badge != null && <span className="shrink-0">{item.badge}</span>}
      {nested && (item.collapsible !== false || item.href) && (
        <span
          aria-hidden="true"
          data-sidebar-marker={active ? "active" : "inactive"}
          className="pointer-events-none invisible absolute inset-y-0 -left-0.5 z-10 w-0.5 origin-top bg-sidebar-primary data-[sidebar-marker=active]:visible"
        />
      )}
    </>
  );
  const link = item.onSelect ? (
    <Button
      variant="plain"
      aria-current={active ? "page" : undefined}
      className={cn(sidebarNavItemClass, itemClasses)}
      onClick={() => {
        item.onSelect?.();
        closeMobile();
      }}
    >
      {label}
    </Button>
  ) : (
    item.href && (
      <LinkComponent
        href={item.href}
        aria-current={
          (item.items ? itemIsActive({ href: item.href, exact: true }, pathname) : active)
            ? "page"
            : undefined
        }
        className={cn(sidebarNavItemClass, "min-w-0 flex-1", itemClasses)}
        onClick={(event) => {
          if (
            !event.defaultPrevented &&
            event.button === 0 &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.shiftKey &&
            !event.altKey
          ) {
            item.onNavigate?.();
            closeMobile();
          }
        }}
      >
        {label}
      </LinkComponent>
    )
  );

  if ("action" in item && item.action) {
    const { label, icon, onClick } = item.action;
    return (
      <li className="flex items-center gap-1">
        {link}
        <IconButton
          label={label}
          variant="secondary"
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring"
          onClick={() => {
            closeMobile();
            onClick();
          }}
        >
          {icon}
        </IconButton>
      </li>
    );
  }
  if (!childList) return link ? <li>{link}</li> : null;
  if (item.collapsible === false)
    return (
      <li>
        {link || (
          <p className="flex items-center gap-2 px-2 pt-2 text-xs font-medium text-muted-foreground uppercase">
            {label}
          </p>
        )}
        {childList}
      </li>
    );

  const chevron = (
    <ChevronDownIcon
      className={cn(
        "size-4 shrink-0 transition-transform motion-reduce:transition-none",
        expanded && "rotate-180",
      )}
      aria-hidden="true"
    />
  );
  return (
    <li>
      <Collapsible.Root open={expanded} onOpenChange={(open) => setExpansion({ pathname, open })}>
        {link ? (
          <div className="flex items-center gap-1">
            {link}
            <IconTooltip label={`${expanded ? labels.collapse : labels.expand} ${item.label}`}>
              <Collapsible.Trigger
                aria-label={`${expanded ? labels.collapse : labels.expand} ${item.label}`}
                className={cn(
                  buttonStyles("plain"),
                  "flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  sidebarFocusClassName,
                )}
              >
                {chevron}
              </Collapsible.Trigger>
            </IconTooltip>
          </div>
        ) : (
          <Collapsible.Trigger className={cn(sidebarNavItemClass, itemClasses)}>
            {label}
            {chevron}
          </Collapsible.Trigger>
        )}
        <Collapsible.Panel>{childList}</Collapsible.Panel>
      </Collapsible.Root>
    </li>
  );
}

export function SidebarNavigation({
  groups,
  pathname = "",
  linkComponent: LinkComponent = Link,
  onNavigate,
  label = "Side navigation",
  labels: overrides,
  className,
}: SidebarNavigationProps) {
  const labels = { expand: "Expand", collapse: "Collapse", ...overrides };
  return (
    <nav aria-label={label} className={cn("min-h-0 flex-1 overflow-y-auto py-2", className)}>
      {groups
        .filter((group) => group.items.length > 0 || group.footer)
        .map((group) => (
          <section key={group.id} aria-label={group.label} className="px-2 py-2">
            {group.label && (
              <h2 className="px-2 pb-2 text-xs font-semibold text-muted-foreground">
                {group.label}
              </h2>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <NavigationItem
                  key={item.id}
                  item={item}
                  pathname={pathname}
                  LinkComponent={LinkComponent}
                  closeMobile={() => onNavigate?.()}
                  labels={labels}
                />
              ))}
            </ul>
            {typeof group.footer === "function" ? group.footer(() => onNavigate?.()) : group.footer}
          </section>
        ))}
    </nav>
  );
}
