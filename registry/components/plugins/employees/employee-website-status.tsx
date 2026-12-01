import type { EmployeeLabels } from "@/components/plugins/employees/labels";
import { statusBadgeClass } from "@/components/status-toggle";
import { cn } from "@/components/utils/cn";

export const employeeWebsiteStatusClass = {
  visible: "bg-status-success text-status-success-foreground",
  hidden: "bg-status-not-started text-status-not-started-foreground",
};

export interface EmployeeWebsiteStatusProps {
  published: boolean | undefined;
  labels: Pick<EmployeeLabels, "websiteVisible" | "websiteHidden" | "websiteUnknown">;
  className?: string;
}

export function EmployeeWebsiteStatus({
  published,
  labels,
  className,
}: EmployeeWebsiteStatusProps) {
  if (published === undefined)
    return <span className={cn("text-muted-foreground", className)}>{labels.websiteUnknown}</span>;
  return (
    <span
      className={cn(
        statusBadgeClass,
        "before:size-1.5 before:shrink-0 before:rounded-full before:bg-current",
        employeeWebsiteStatusClass[published ? "visible" : "hidden"],
        className,
      )}
    >
      {published ? labels.websiteVisible : labels.websiteHidden}
    </span>
  );
}
