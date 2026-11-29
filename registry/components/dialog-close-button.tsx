"use client";

import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";

import { buttonStyles } from "@/components/buttons";
import { IconTooltip } from "@/components/icon-tooltip";

export interface DialogCloseButtonProps {
  label: string;
  disabled?: boolean;
}

export function DialogCloseButton({ label, disabled }: DialogCloseButtonProps) {
  return (
    <IconTooltip label={label}>
      <Dialog.Close
        type="button"
        aria-label={label}
        disabled={disabled}
        className={buttonStyles("secondary", "icon")}
      >
        <XIcon aria-hidden="true" />
      </Dialog.Close>
    </IconTooltip>
  );
}
