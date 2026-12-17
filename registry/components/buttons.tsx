import type { ComponentPropsWithRef, ReactNode } from "react";

import { IconTooltip } from "@/components/icon-tooltip";
import { cn } from "@/components/utils/cn";
import { destructiveActionClass } from "@/components/utils/destructive-action";

const base =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:border-border disabled:bg-background disabled:text-foreground disabled:hover:bg-background disabled:hover:text-foreground aria-disabled:cursor-not-allowed data-disabled:cursor-not-allowed [&_svg]:size-4";

const variants = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
  secondary: "bg-transparent text-foreground hover:text-primary",
  outline:
    "border border-border bg-background text-foreground hover:bg-accent hover:text-accent-foreground",
  destructive: cn("border border-transparent", destructiveActionClass),
  link: "text-primary underline-offset-4 hover:underline",
};

export type ButtonVariant = keyof typeof variants | "plain";
export type ButtonSize = "default" | "icon";

/** Also use on links and library triggers that own their element and keyboard behavior. */
export function buttonStyles(variant: ButtonVariant = "outline", size: ButtonSize = "default") {
  if (variant === "plain")
    return "cursor-pointer disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-disabled:cursor-not-allowed";
  return cn(
    base,
    variants[variant],
    size === "icon" ? "size-10 shrink-0 p-0 md:size-8" : "min-h-10 px-3 md:min-h-8",
  );
}

export type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles(variant, size), className)} {...props} />;
}

export function ExpandingButtonLabel({
  expanded,
  children,
}: {
  expanded: boolean;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid min-w-0 motion-safe:transition-[grid-template-columns] motion-safe:duration-150",
        expanded ? "grid-cols-[1fr] ease-out" : "grid-cols-[0fr] ease-in",
      )}
    >
      <span className="min-w-0 overflow-hidden whitespace-nowrap">
        <span className="ps-2">{children}</span>
      </span>
    </span>
  );
}

export function FloatingToolbar({ className, ...props }: ComponentPropsWithRef<"fieldset">) {
  return (
    <fieldset
      data-floating-toolbar=""
      className={cn(
        "absolute top-1 right-1 flex w-fit items-center gap-1 rounded-xl bg-card/80 p-1 ring-1 ring-foreground/10 backdrop-blur-md",
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({
  variant = "outline",
  className,
  label,
  ...props
}: Omit<ButtonProps, "size" | "aria-label"> & { label: string }) {
  return (
    <IconTooltip label={label}>
      <Button
        {...props}
        size="icon"
        variant={variant}
        aria-label={label}
        className={cn(
          variant === "outline" &&
            "in-data-[floating-toolbar]:border-transparent in-data-[floating-toolbar]:bg-transparent in-data-[floating-toolbar]:enabled:hover:border-white",
          className,
        )}
      />
    </IconTooltip>
  );
}
