import { MicIcon, PlusIcon } from "lucide-react";
import { useId, type ComponentPropsWithRef } from "react";

import { cn } from "@/components/utils/cn";

export type AttachmentActionProps = Omit<ComponentPropsWithRef<"button">, "children" | "type"> & {
  kind: "file" | "audio";
  label?: string;
  description?: string;
};

export function AttachmentAction({
  kind,
  label = kind === "file" ? "Attachments" : "Audio note",
  description,
  className,
  "aria-describedby": describedBy,
  ...props
}: AttachmentActionProps) {
  const labelId = `factory-attachment-action-label-${useId()}`;
  const descriptionId = `factory-attachment-action-description-${useId()}`;
  const Icon = kind === "file" ? PlusIcon : MicIcon;

  return (
    <button
      type="button"
      aria-labelledby={labelId}
      aria-describedby={
        description ? [descriptionId, describedBy].filter(Boolean).join(" ") : describedBy
      }
      className={cn(
        "flex min-h-28 w-full items-center gap-4 rounded-xl border border-dashed border-primary/50 bg-primary/5 p-4 text-start text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none enabled:cursor-pointer enabled:hover:border-primary enabled:hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors",
        className,
      )}
      {...props}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 space-y-1 wrap-anywhere">
        <span id={labelId} className="block font-semibold">
          {label}
        </span>
        {description && (
          <span id={descriptionId} className="block text-xs text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
