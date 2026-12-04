import { Avatar } from "@base-ui/react/avatar";

import { cn } from "@/components/utils/cn";

export function EmployeeAvatar({
  employee,
  className,
}: {
  employee: { name: string; image?: string | null };
  className?: string;
}) {
  return (
    <Avatar.Root
      className={cn(
        "flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border",
        className,
      )}
    >
      <Avatar.Image className="size-full object-cover" src={employee.image ?? undefined} alt="" />
      <Avatar.Fallback>
        {employee.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0))
          .join("")
          .toUpperCase()}
      </Avatar.Fallback>
    </Avatar.Root>
  );
}
