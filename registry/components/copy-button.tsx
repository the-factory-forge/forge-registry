"use client";
import { Toast } from "@base-ui/react/toast";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";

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
  const [lastCopy, setLastCopy] = useState<{ value: string } | null>(null);
  const copied = lastCopy?.value === value;
  const Icon = copied ? CheckIcon : CopyIcon;

  useEffect(() => {
    if (!lastCopy) return;
    const timeout = window.setTimeout(() => setLastCopy(null), 2000);
    return () => window.clearTimeout(timeout);
  }, [lastCopy]);

  return (
    <>
      <IconButton
        variant="secondary"
        disabled={!value}
        label={label}
        className={cn("size-10 shrink-0 p-0 text-muted-foreground md:size-8", className)}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setLastCopy({ value });
          } catch {
            setLastCopy(null);
            add({ title: errorLabel, type: "error" });
          }
        }}
      >
        <Icon
          className={cn("size-4 shrink-0", copied && "text-status-success-foreground")}
          aria-hidden="true"
        />
      </IconButton>
      <output className="sr-only">{copied && copiedLabel}</output>
    </>
  );
}
