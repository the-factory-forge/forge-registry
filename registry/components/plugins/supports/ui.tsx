"use client";
import { Markdown } from "@tanstack/markdown/react";
import { useEffect, useMemo, useState } from "react";

import { Attachment, AttachmentMetadata } from "@/components/attachments";
import { Button, buttonStyles } from "@/components/buttons";
import { LoadingBadge } from "@/components/loading-indicator";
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
import { TableStatusFilter, tableStatusBadgeClass } from "@/components/table-status-filter";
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

export const supportStatusBadgeClass = tableStatusBadgeClass;
const statusColors = {
  open: "bg-status-pending text-status-pending-foreground",
  closed: "bg-status-success text-status-success-foreground",
  canceled: "bg-muted-foreground/15 text-muted-foreground",
} satisfies Record<SupportStatus, string>;

export function SupportStatusFilter({
  status,
  onChange,
  labels,
}: {
  status?: SupportStatus;
  onChange: (status: SupportStatus | undefined) => void;
  labels: typeof supportsLabels;
}) {
  return (
    <TableStatusFilter
      status={status}
      onChange={onChange}
      label={labels.filterByStatus}
      allLabel={labels.allStatuses}
      options={supportStatusSchema.options.map((value) => ({
        value,
        label: labels[value],
        className: statusColors[value],
      }))}
    />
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
    <span className={cn(supportStatusBadgeClass, statusColors[status])}>{labels[status]}</span>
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
function SavedAttachment({
  file,
  client,
  labels,
}: {
  file: SupportAttachment;
  client: SupportsClient;
  labels: SupportsLabels;
}) {
  const [attempt, retry] = useState(0);
  const request = useMemo(() => ({ client, id: file.id, attempt }), [client, file.id, attempt]);
  const [result, setResult] = useState<{ request: typeof request; url?: string }>();
  const state = result?.request === request ? result : undefined;
  const failed = !!state && !state.url;
  useEffect(() => {
    let active = true;
    void request.client
      .getAttachment(request.id)
      .then(({ url }) => {
        if (!/^(https?:\/\/|blob:)/.test(url) && !/^\/(?!\/)/.test(url))
          throw new Error("Invalid image URL");
        if (active) setResult({ request, url });
      })
      .catch(() => {
        if (active) setResult({ request });
      });
    return () => {
      active = false;
    };
  }, [request]);
  return (
    <figure aria-label={file.name} className="w-48 max-w-full">
      <Attachment
        name={file.name}
        fileDetails={<AttachmentMetadata size={file.size} />}
        caption={false}
        state={failed ? "error" : "done"}
        description={failed ? labels.imageError : undefined}
        media={
          failed ? (
            <Button aria-label={`${labels.retry}: ${file.name}`} onClick={() => retry(attempt + 1)}>
              {labels.retry}
            </Button>
          ) : state?.url ? (
            <a
              href={state.url}
              target="_blank"
              rel="noopener noreferrer"
              className="size-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <img
                src={state.url}
                alt={file.name}
                className="size-full object-contain"
                onError={() => setResult({ request })}
              />
            </a>
          ) : (
            <LoadingBadge label={labels.loading} />
          )
        }
      />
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
          <SavedAttachment key={file.id} file={file} client={client} labels={labels} />
        ))}
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  ) : null;
}
