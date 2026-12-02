"use client";

import { CopyButton, type CopyButtonProps } from "@/components/copy-button";

export interface CopyEmailButtonProps extends Omit<CopyButtonProps, "value"> {
  email: string;
}

export function CopyEmailButton({
  email,
  label = "Copy email address",
  copiedLabel = "Email address copied",
  errorLabel = "Could not copy the email address. Select and copy it manually.",
  ...props
}: CopyEmailButtonProps) {
  return (
    <CopyButton
      {...props}
      value={email}
      label={label}
      copiedLabel={copiedLabel}
      errorLabel={errorLabel}
    />
  );
}
