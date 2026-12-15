import type { ReactNode } from "react";

import {
  pluginPageClass,
  pluginTitleClass,
  tablePanelClass,
} from "@/components/utils/table-styles";

export const fieldStyle =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm";
export const panelStyle = tablePanelClass + " space-y-4 max-sm:p-4";
export const headingStyle = pluginTitleClass;
export const workspaceStyle = pluginPageClass + " space-y-4 sm:space-y-6";
export function formatDuration(ms: number) {
  const seconds = Math.abs(Math.floor(ms / 1000));
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return (ms < 0 ? "-" : "") + parts.map((n) => String(n).padStart(2, "0")).join(":");
}

export function TimeSummary({ items }: { items: readonly [string, string | number][] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-4 sm:gap-x-12">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function TimeField({
  name,
  children,
  required,
}: {
  name: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-sm font-medium">
      <span>
        {name}
        {required && <span aria-hidden="true"> *</span>}
      </span>
      {children}
    </label>
  );
}
