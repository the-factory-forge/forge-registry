import type { EmployeeLabels } from "@/components/plugins/employees/labels";
import { StatusToggle, statusBadgeClass } from "@/components/status-toggle";
import { cn } from "@/components/utils/cn";

export const employeeWebsiteStatusClass = {
  visible: "bg-status-success text-status-success-foreground",
  hidden: "bg-status-not-started text-status-not-started-foreground",
};

export interface EmployeeWebsiteStatusProps {
  published: boolean | undefined;
  labels: Pick<EmployeeLabels, "websiteVisible" | "websiteHidden" | "websiteUnknown">;
  toggleLabel?: string;
  disabled?: boolean;
  onPressedChange?: (published: boolean) => void;
  className?: string;
}

export function EmployeeWebsiteStatus({
  published,
  labels,
  toggleLabel,
  disabled,
  onPressedChange,
  className,
}: EmployeeWebsiteStatusProps) {
  if (published === undefined)
    return <span className={cn("text-muted-foreground", className)}>{labels.websiteUnknown}</span>;
  if (onPressedChange && toggleLabel) {
    return (
      <StatusToggle
        label={toggleLabel}
        pressed={published}
        disabled={disabled}
        onPressedChange={onPressedChange}
        className={cn(employeeWebsiteStatusClass[published ? "visible" : "hidden"], className)}
      >
        {published ? labels.websiteVisible : labels.websiteHidden}
      </StatusToggle>
    );
  }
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
