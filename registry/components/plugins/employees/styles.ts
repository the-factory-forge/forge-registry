import { buttonStyles } from "@/components/buttons";

export const inputClass =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive md:text-sm";
export const buttonClass = buttonStyles("secondary");
export const primaryButtonClass = buttonStyles("primary");
export const outlineButtonClass = buttonStyles("outline");
export const iconButtonClass = buttonStyles("outline", "icon");
export const dialogClass =
  "fixed max-h-[calc(100dvh-2rem)] scroll-pt-56 scroll-pb-32 overflow-y-auto top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border border-border bg-background px-6 text-foreground shadow-lg";
