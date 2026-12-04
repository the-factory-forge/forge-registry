"use client";

import { useLayoutEffect, useRef, type ComponentType } from "react";

import { IconTooltip } from "@/components/icon-tooltip";
import { Link, type LinkProps } from "@/components/link";
import { StatusCount, StatusDot, type StatusTone } from "@/components/status";
import { cn } from "@/components/utils/cn";
import {
  sectionNavigationClass,
  sectionNavigationLinkClass,
} from "@/components/utils/section-navigation";

export interface TabsItem {
  value: string;
  label: string;
  href: string;
  disabled?: boolean;
  indicator?: { count: number } | { tone: StatusTone; label: string };
}

export interface TabsProps {
  items: readonly TabsItem[];
  value: string;
  label?: string;
  className?: string;
  linkComponent?: ComponentType<LinkProps>;
}

export function Tabs({
  items,
  value,
  label = "Sections",
  className,
  linkComponent: A = Link,
}: TabsProps) {
  const activeLine = useRef<HTMLSpanElement>(null);
  const previousLine = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    const previous = previousLine.current;
    const current = activeLine.current;
    previousLine.current = current;
    if (!previous?.isConnected || !current || current === previous) return;

    // Measure the outgoing line mid-slide so rapid selections continue from its visible position.
    const from = previous.getBoundingClientRect();
    previous.getAnimations().forEach((animation) => animation.cancel());
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const to = current.getBoundingClientRect();
    if (!from.width || !to.width) return;
    current.animate(
      [
        { transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` },
        { transform: "none" },
      ],
      { duration: 200, easing: "ease-out" },
    );
  });

  return (
    <nav aria-label={label} className={cn(sectionNavigationClass, "min-w-0", className)}>
      {items.map((item) => {
        const selected = !item.disabled && item.value === value;
        const indicator = item.indicator;
        const status = indicator && "tone" in indicator ? indicator : undefined;
        const tabClass = cn(
          sectionNavigationLinkClass(selected),
          "relative inline-flex min-h-11 items-center border-transparent whitespace-nowrap md:min-h-9",
          item.disabled && "cursor-not-allowed opacity-50 hover:text-muted-foreground",
        );
        const content = (
          <>
            {item.label}
            <span
              ref={selected ? activeLine : undefined}
              data-slot="tabs-underline"
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 -bottom-0.5 origin-left border-b-2 border-primary motion-reduce:transform-none!",
                !selected && "invisible",
              )}
            />
            {indicator && "count" in indicator && (
              <StatusCount
                count={indicator.count}
                className="relative z-1 ms-1 -me-7 min-w-6 -translate-y-1 justify-center px-1"
              />
            )}
            {status && (
              <StatusDot
                tone={status.tone}
                className="absolute end-1.5 top-1/2 -mt-1 -translate-y-1/2"
              />
            )}
          </>
        );
        if (item.disabled) {
          return (
            <span
              key={item.value}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Expose the unavailable destination without a navigation target.
              role="link"
              aria-disabled="true"
              title={status?.label}
              className={tabClass}
            >
              {content}
            </span>
          );
        }
        return (
          <IconTooltip key={item.value} label={status?.label}>
            <A
              href={item.href}
              aria-current={selected ? "page" : false}
              aria-description={status?.label}
              className={tabClass}
            >
              {content}
            </A>
          </IconTooltip>
        );
      })}
    </nav>
  );
}
