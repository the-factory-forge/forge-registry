"use client";
import { UploadIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { Button } from "@/components/buttons";
import { cn } from "@/components/utils/cn";

export interface PhotoPickerProps {
  preview: ReactNode;
  onSelect: (file: File) => void;
  layout?: "beside" | "overlay";
  inputId?: string;
  inputLabel?: string;
  buttonLabel?: string;
  buttonAriaLabel?: string;
  disabled?: boolean;
}

export function PhotoPicker({
  preview,
  onSelect,
  layout = "beside",
  inputId,
  inputLabel,
  buttonLabel = "Photo",
  buttonAriaLabel,
  disabled,
}: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className={layout === "overlay" ? "relative" : "flex items-center gap-4"}>
      {preview}
      <Button
        className={cn("min-w-0 py-2", layout === "overlay" && "absolute right-2 bottom-2")}
        aria-label={buttonAriaLabel}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <UploadIcon aria-hidden="true" className="size-4 shrink-0" />
        {buttonLabel}
      </Button>
      <input
        ref={input}
        id={inputId}
        aria-label={inputLabel}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onSelect(file);
        }}
      />
    </div>
  );
}
