import { buttonStyles } from "@/components/buttons";
import { Link } from "@/components/link";
import { cn } from "@/components/utils/cn";

export type CtaVariant = "primary" | "secondary" | "outline" | "onDark";
export type CtaSize = "default" | "lg";

const variantClasses: Record<CtaVariant, string> = {
  primary: "focus-visible:ring-primary/40",
  secondary:
    "bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-secondary/40",
  outline: "hover:bg-muted focus-visible:ring-ring/40",
  onDark:
    "bg-background text-foreground hover:bg-background/90 hover:text-foreground focus-visible:ring-background/50",
};

const sizeClasses: Record<CtaSize, string> = {
  default: "h-11 px-5 text-sm",
  lg: "h-12 px-7 text-base",
};

const base =
  "rounded-lg font-semibold whitespace-nowrap focus-visible:ring-3 [&_svg]:size-5 [&_svg]:shrink-0";

export interface CtaButtonProps {
  children: React.ReactNode;
  variant?: CtaVariant;
  size?: CtaSize;
  className?: string;
}

export function CtaLink({
  href,
  children,
  variant = "primary",
  size = "default",
  className,
}: CtaButtonProps & { href: string }) {
  return (
    <Link
      href={href}
      className={cn(
        buttonStyles(variant === "onDark" ? "secondary" : variant),
        base,
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function CtaExternal({
  href,
  children,
  variant = "primary",
  size = "default",
  className,
}: CtaButtonProps & { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        buttonStyles(variant === "onDark" ? "secondary" : variant),
        base,
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
    >
      {children}
    </a>
  );
}
