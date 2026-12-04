import { TerminalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CopyButton } from "@/components/copy-button";

const installPrefix = "pnpm dlx shadcn add";

export function LivePreview({
  labelledBy,
  title,
  item,
  children,
}: {
  labelledBy?: string;
  title: string;
  item: string;
  children: ReactNode;
}) {
  const command = `${installPrefix} ${item}`;

  return (
    <figure
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : title}
      className="rounded-xl border border-border bg-card"
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-t-xl border-b border-border bg-secondary/40 px-4 py-2 sm:px-8">
        <span className="text-sm font-medium">Live preview</span>
        <div className="ms-auto flex max-w-full min-w-0 items-center gap-2 rounded-lg bg-primary/5 px-2 py-1">
          <TerminalIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <code className="min-w-0 text-xs wrap-anywhere select-all">
            {installPrefix} <span className="inline-block max-w-full">{item}</span>
          </code>
          <CopyButton
            value={command}
            label={`Copy install command for ${title}`}
            copiedLabel="Install command copied."
          />
        </div>
      </figcaption>
      {children}
    </figure>
  );
}
