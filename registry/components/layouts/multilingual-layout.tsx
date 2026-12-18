"use client";

import { PinIcon } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { Button, IconButton } from "@/components/buttons";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";

export interface MultilingualSelection {
  active: string;
  pinned?: string;
}

export interface MultilingualLayoutProps {
  locales: readonly { code: string; name: string }[];
  value: MultilingualSelection;
  onValueChange: (value: MultilingualSelection) => void;
  /** Keep drafts in the host, keyed by language code. */
  children: (code: string) => ReactNode;
  label?: string;
  pinLabel?: (name: string) => string;
  unpinLabel?: (name: string) => string;
  className?: string;
}

export function MultilingualLayout({
  locales,
  value,
  onValueChange,
  children,
  label = "Language",
  pinLabel = (name) => `Pin ${name}`,
  unpinLabel = (name) => `Unpin ${name}`,
  className,
}: MultilingualLayoutProps) {
  const pinned = locales.find(({ code }) => code === value.pinned);
  const tabs = locales.filter((locale) => locale !== pinned);
  const active = tabs.find(({ code }) => code === value.active) ?? tabs[0];
  const focusTarget = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      // Let Tabs register the restored tab before setting its roving focus.
      queueMicrotask(() => focusTarget.current?.focus());
      moveFocus.current = false;
    }
  }, [pinned?.code]);

  if (!locales.length) return null;
  if (locales.length === 1) return <div className={className}>{children(locales[0].code)}</div>;

  function togglePin() {
    moveFocus.current = true;
    if (pinned) {
      onValueChange({ active: pinned.code });
      return;
    }
    const next = tabs[(tabs.indexOf(active) + 1) % tabs.length];
    onValueChange({ active: next.code, pinned: active.code });
  }

  return (
    <div className={cn("@container/languages min-w-0", className)}>
      <Tabs.Root
        value={active.code}
        onValueChange={(code: string) => onValueChange({ active: code, pinned: pinned?.code })}
        className={cn(
          "grid grid-cols-1 items-start gap-4",
          pinned && "@2xl/languages:grid-cols-2 @2xl/languages:gap-x-8",
        )}
      >
        {pinned && (
          <Button
            ref={focusTarget}
            variant="secondary"
            aria-label={unpinLabel(pinned.name)}
            onClick={togglePin}
            className="min-h-11 max-w-full justify-self-start bg-primary/10 font-semibold text-primary hover:bg-primary/15 md:min-h-10"
          >
            <span lang={pinned.code} className="wrap-anywhere">
              {pinned.name}
            </span>
            <PinIcon aria-hidden="true" className="size-4 shrink-0 fill-current" />
          </Button>
        )}
        <div className="group/languages relative grid min-w-0 auto-cols-max grid-flow-col items-center overflow-x-auto border-b border-border">
          {/* The action shares the selected tab's grid cell but stays outside the tablist. */}
          <Tabs.List key={pinned?.code} aria-label={label} className="contents">
            {tabs.map((locale, index) => (
              <Tabs.Tab
                key={locale.code}
                ref={!pinned && locale === active ? focusTarget : undefined}
                value={locale.code}
                type="button"
                lang={locale.code}
                style={{ gridArea: `1 / ${index + 1}` }}
              >
                {locale.name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {!pinned && (
            <IconButton
              variant="secondary"
              label={pinLabel(active.name)}
              onClick={togglePin}
              style={{ gridColumn: `${tabs.indexOf(active) + 1} / span 1` }}
              className="absolute top-0 right-0 size-6 items-start justify-end opacity-0 group-has-[[aria-selected=true]:hover]/languages:opacity-100 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-inset md:size-6 [@media(hover:none)]:opacity-100"
            >
              <PinIcon
                aria-hidden="true"
                className="size-4 shrink-0 rounded-full bg-primary p-0.5 text-primary-foreground"
              />
            </IconButton>
          )}
        </div>
        {pinned && (
          <section
            aria-label={pinned.name}
            className="col-start-1 row-start-2 -m-2 min-w-0 self-stretch rounded-lg bg-primary/8 p-2"
          >
            {children(pinned.code)}
          </section>
        )}
        <Tabs.Panel key={active.code} value={active.code} className="min-w-0">
          {children(active.code)}
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  );
}
