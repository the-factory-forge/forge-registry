"use client";
import { Toast } from "@base-ui/react/toast";
import { CopyIcon } from "lucide-react";

import { type ActionToastData } from "@/components/action-toast";
import { IconButton } from "@/components/buttons";
import { cn } from "@/components/utils/cn";

export interface CopyButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  errorLabel?: string;
  className?: string;
}

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied.",
  errorLabel = "Could not copy. Select the text and copy it manually.",
  className,
}: CopyButtonProps) {
  const { add } = Toast.useToastManager<ActionToastData>();

  return (
    <IconButton
      variant="secondary"
      disabled={!value}
      label={label}
      className={cn("size-10 shrink-0 p-0 text-muted-foreground md:size-8", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          add({ title: copiedLabel, type: "success" });
        } catch {
          add({ title: errorLabel, type: "error" });
        }
      }}
    >
      <CopyIcon className="size-4 shrink-0" aria-hidden="true" />
    </IconButton>
  );
}
