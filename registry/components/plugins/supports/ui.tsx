"use client";
import { Markdown } from "@tanstack/markdown/react";
import { FunnelIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button, ExpandingButtonLabel, buttonStyles } from "@/components/buttons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";
import { IconTooltip } from "@/components/icon-tooltip";
import { NativeSelect } from "@/components/native-select";
import type { SupportsLabels, supportsLabels } from "@/components/plugins/supports/labels";
import { supportPrioritySchema, supportStatusSchema } from "@/components/plugins/supports/schema";
import type {
  SupportAttachment,
  SupportPriority,
  SupportStatus,
  SupportType,
  SupportsClient,
} from "@/components/plugins/supports/types";
import { cn } from "@/components/utils/cn";

export const buttonClass = buttonStyles("outline");
export const primaryClass = buttonStyles("primary");
export const inputClass =
  "min-h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 md:text-sm";
export function isSelectablePriority(priority: SupportPriority | null | undefined) {
  return priority != null && priority !== "P4";
}
export function SupportPrioritySelect({
  value,
  onChange,
  labels,
  disabled,
}: {
  value: SupportPriority | null;
  onChange: (value: SupportPriority | null) => void;
  labels: SupportsLabels;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium text-foreground">
      <span>{labels.priority}</span>
      <NativeSelect
        aria-label={labels.priority}
        className={inputClass}
        disabled={disabled}
        value={isSelectablePriority(value) ? value : ""}
        onChange={(event) =>
          onChange(event.target.value ? supportPrioritySchema.parse(event.target.value) : null)
        }
      >
        <option value="">{labels.noPriority}</option>
        {supportPrioritySchema.options.filter(isSelectablePriority).map((code) => (
          <option key={code} value={code}>
            {labels[code]}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
export function SupportMarkdown({ value }: { value: string }) {
  return (
    <div className="min-w-0 space-y-3 text-sm leading-7 break-words [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:border-l [&_blockquote]:border-border [&_blockquote]:pl-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:p-2 [&_ul]:list-disc">
      <Markdown
        allowHtml={false}
        urlTransform={(_url, kind, safe) => (kind === "image" ? null : safe)}
        components={{ h1: ({ children }) => <h2>{children}</h2> }}
      >
        {value}
      </Markdown>
    </div>
  );
}
const supportBadgeClass =
  "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium";

export function SupportTypeBadge({ type, labels }: { type: SupportType; labels: SupportsLabels }) {
  return <span className={cn(supportBadgeClass, "text-muted-foreground")}>{labels[type]}</span>;
}

export const supportStatusBadgeClass = `${supportBadgeClass} gap-1.5 before:size-1.5 before:shrink-0 before:rounded-full before:bg-current`;
const statusColors = {
  open: { background: "bg-status-pending", foreground: "text-status-pending-foreground" },
  closed: { background: "bg-status-success", foreground: "text-status-success-foreground" },
  canceled: { background: "bg-muted-foreground/15", foreground: "text-muted-foreground" },
} satisfies Record<SupportStatus, { background: string; foreground: string }>;

export function SupportStatusFilter({
  status,
  onChange,
  labels,
}: {
  status?: SupportStatus;
  onChange: (status: SupportStatus | undefined) => void;
  labels: typeof supportsLabels;
}) {
  const label = status ? `${labels.filterByStatus}: ${labels[status]}` : labels.filterByStatus;
  return (
    <DropdownMenu>
      <IconTooltip label={label} disabled={Boolean(status)}>
        <DropdownMenuTrigger
          aria-label={label}
          className={cn(
            buttonStyles("outline"),
            "max-w-full gap-0 px-2.75 md:px-1.75",
            status && statusColors[status].background,
          )}
        >
          <span
            className={cn(
              "inline-flex min-w-0 items-center",
              status && statusColors[status].foreground,
            )}
          >
            <FunnelIcon aria-hidden="true" className={cn("shrink-0", status && "fill-current")} />
            {supportStatusSchema.options.map((value) => (
              <ExpandingButtonLabel key={value} expanded={value === status}>
                {labels[value]}
              </ExpandingButtonLabel>
            ))}
          </span>
        </DropdownMenuTrigger>
      </IconTooltip>
      <DropdownMenuContent align="end" className="w-max rounded-xl">
        <DropdownMenuRadioGroup
          aria-label={labels.filterByStatus}
          value={status ?? ""}
          onValueChange={(value: SupportStatus | "") => onChange(value || undefined)}
        >
          {(["", ...supportStatusSchema.options] as const).map((value) => (
            <DropdownMenuRadioItem
              key={value}
              value={value}
              closeOnClick
              className="min-h-10 rounded-md md:min-h-8"
            >
              {value ? <SupportStatusBadge status={value} labels={labels} /> : labels.allStatuses}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
export function SupportStatusBadge({
  status,
  labels,
}: {
  status: SupportStatus;
  labels: SupportsLabels;
}) {
  return (
    <span
      className={cn(
        supportStatusBadgeClass,
        statusColors[status].background,
        statusColors[status].foreground,
      )}
    >
      {labels[status]}
    </span>
  );
}
export function supportError(error: unknown, labels: SupportsLabels) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  if (code === "STORAGE_NOT_CONFIGURED") return labels.storageMissing;
  if (code === "INVALID") return labels.invalid;
  if (code === "FORBIDDEN") return labels.forbidden;
  if (code === "CONFLICT") return labels.conflict;
  return labels.saveError;
}
function Attachment({
  file,
  client,
  labels,
}: {
  file: SupportAttachment;
  client: SupportsClient;
  labels: SupportsLabels;
}) {
  const [state, setState] = useState<{ url?: string; error?: boolean }>({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    void client
      .getAttachment(file.id)
      .then(({ url }) => {
        if (!/^(https?:\/\/|blob:)/.test(url) && !/^\/(?!\/)/.test(url))
          throw new Error("Invalid image URL");
        if (active) setState({ url });
      })
      .catch(() => {
        if (active) setState({ error: true });
      });
    return () => {
      active = false;
    };
  }, [client, file.id, attempt]);
  return (
    <figure className="w-40 max-w-full space-y-1">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
        {state.error ? (
          <Button
            aria-label={`${labels.retry}: ${file.name}`}
            onClick={() => {
              setState({});
              retry(attempt + 1);
            }}
          >
            {labels.retry}
          </Button>
        ) : state.url ? (
          <a
            href={state.url}
            target="_blank"
            rel="noopener noreferrer"
            className="size-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img
              src={state.url}
              alt={file.name}
              className="size-full object-contain"
              onError={() => setState({ error: true })}
            />
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">{labels.loading}</span>
        )}
      </div>
      <figcaption className="text-xs break-words text-muted-foreground">{file.name}</figcaption>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {labels.imageError}
        </p>
      )}
    </figure>
  );
}
export function SupportAttachments({
  files,
  client,
  labels,
  note,
}: {
  files: readonly SupportAttachment[];
  client: SupportsClient;
  labels: SupportsLabels;
  note?: string;
}) {
  return files.length ? (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3">
        {files.map((file) => (
          <Attachment key={file.id} file={file} client={client} labels={labels} />
        ))}
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  ) : null;
}
