"use client";

import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type ComponentType,
  type Ref,
} from "react";

import { buttonStyles } from "@/components/buttons";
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
  ref?: Ref<HTMLElement>;
  items: readonly TabsItem[];
  value: string;
  label?: string;
  className?: string;
  linkComponent?: ComponentType<LinkProps>;
}

const SlideUnderline = createContext<((line: HTMLSpanElement) => void) | null>(null);
const listClass = cn(sectionNavigationClass, "min-w-0");

function tabClass(selected: boolean, disabled?: boolean) {
  return cn(
    buttonStyles("plain"),
    sectionNavigationLinkClass(selected),
    "relative inline-flex min-h-11 items-center justify-center border-transparent whitespace-nowrap md:min-h-9",
    disabled && "opacity-50 hover:text-muted-foreground",
  );
}

function useSlideUnderline() {
  const previousLine = useRef<HTMLSpanElement>(null);
  return useCallback((current: HTMLSpanElement) => {
    const previous = previousLine.current;
    previousLine.current = current;
    if (!previous?.isConnected || current === previous) return;

    // Measure the outgoing line mid-slide so rapid selections continue from its visible position.
    const from = previous.getBoundingClientRect();
    previous.getAnimations().forEach((animation) => animation.cancel());
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const to = current.getBoundingClientRect();
    if (!from.width || !to.width) return;
    current.animate(
      [
        {
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scaleX(${from.width / to.width})`,
        },
        { transform: "none" },
      ],
      { duration: 200, easing: "ease-out" },
    );
  }, []);
}

function TabUnderline({ selected }: { selected: boolean }) {
  const slide = useContext(SlideUnderline);
  const line = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (selected && line.current) slide?.(line.current);
  }, [selected, slide]);

  return (
    <span
      ref={line}
      data-slot="tabs-underline"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 -bottom-0.5 origin-left border-b-2 border-primary motion-reduce:transform-none!",
        !selected && "invisible",
      )}
    />
  );
}

export function Tabs({
  ref,
  items,
  value,
  label = "Sections",
  className,
  linkComponent: A = Link,
}: TabsProps) {
  const slide = useSlideUnderline();
  return (
    <SlideUnderline.Provider value={slide}>
      <nav ref={ref} aria-label={label} className={cn(listClass, className)}>
        {items.map((item) => {
          const selected = !item.disabled && item.value === value;
          const indicator = item.indicator;
          const status = indicator && "tone" in indicator ? indicator : undefined;
          const content = (
            <>
              {item.label}
              <TabUnderline selected={selected} />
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
                className={tabClass(selected, item.disabled)}
              >
                {content}
              </span>
            );
          }
          return (
            <IconTooltip key={item.value} label={status?.label}>
              <A
                href={item.href}
                aria-current={selected ? (item.href.startsWith("#") ? "location" : "page") : false}
                aria-description={status?.label}
                className={tabClass(selected, item.disabled)}
              >
                {content}
              </A>
            </IconTooltip>
          );
        })}
      </nav>
    </SlideUnderline.Provider>
  );
}

Tabs.Root = BaseTabs.Root;
Tabs.Panel = BaseTabs.Panel;

Tabs.List = function TabList({
  children,
  className,
  ...props
}: Omit<BaseTabs.List.Props, "className"> & { className?: string }) {
  const slide = useSlideUnderline();
  return (
    <SlideUnderline.Provider value={slide}>
      <BaseTabs.List {...props} className={cn(listClass, className)}>
        {children}
      </BaseTabs.List>
    </SlideUnderline.Provider>
  );
};

Tabs.Tab = function Tab({ children, ...props }: Omit<BaseTabs.Tab.Props, "className" | "render">) {
  return (
    <BaseTabs.Tab
      {...props}
      className={({ active, disabled }) => tabClass(active, disabled)}
      render={(buttonProps, { active }) => (
        <button {...buttonProps}>
          {children}
          <TabUnderline selected={active} />
        </button>
      )}
    />
  );
};
