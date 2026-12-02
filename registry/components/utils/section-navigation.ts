import { cn } from "@/components/utils/cn";

export const sectionNavigationClass = "flex overflow-x-auto border-b border-border";

export function sectionNavigationLinkClass(active: boolean) {
  return cn(
    "shrink-0 border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
    active && "border-primary text-primary",
  );
}
