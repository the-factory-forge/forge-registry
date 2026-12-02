import { Avatar } from "@base-ui/react/avatar";

import { buttonStyles } from "@/components/buttons";
import { CopyEmailButton } from "@/components/copy-email-button";
import { IconTooltip } from "@/components/icon-tooltip";
import {
  EmployeePhotoField,
  type EmployeePhotoFieldProps,
} from "@/components/plugins/employees/employee-photo-field";
import type { EmployeeLabels } from "@/components/plugins/employees/labels";
import { isEmployeeAdmin, type Employee } from "@/components/plugins/employees/schema";
import { LinkedinIcon } from "@/components/social-icons";
import { cn } from "@/components/utils/cn";

export function EmployeeAvatar({
  employee,
  className,
}: {
  employee: Employee;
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

function linkedInProfile(value?: string | null) {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    (url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com")) &&
    /^\/in\/[^/]+\/?$/.test(url.pathname)
  )
    return url.href;
}

export function EmployeeProfileSummary({
  employee,
  labels,
  photo,
}: {
  employee: Employee;
  labels: EmployeeLabels;
  photo?: Omit<EmployeePhotoFieldProps, "src" | "avatar">;
}) {
  const linkedin = linkedInProfile(employee.linkedinUrl);
  const avatar = (
    <EmployeeAvatar
      employee={employee}
      className="size-16 bg-muted text-xl font-medium text-muted-foreground"
    />
  );
  return (
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-2xl border border-border bg-card p-5 text-card-foreground sm:p-6">
      <div className="flex max-w-full min-w-0 items-center gap-4">
        {photo ? <EmployeePhotoField {...photo} src={employee.image} avatar={avatar} /> : avatar}
        <div className="min-w-0">
          <h1 className="text-lg font-semibold wrap-anywhere">{employee.name}</h1>
          <div className="group/email flex w-fit max-w-full items-center gap-1 text-sm text-muted-foreground">
            <a
              href={`mailto:${encodeURIComponent(employee.email).replace("%40", "@")}`}
              className="min-w-0 rounded-sm wrap-anywhere underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {employee.email}
            </a>
            <CopyEmailButton
              email={employee.email}
              label={labels.copyEmail}
              copiedLabel={labels.emailCopied}
              errorLabel={labels.copyEmailError}
              className="group-hover/email:opacity-100 group-has-[:focus-visible]/email:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0"
            />
          </div>
        </div>
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-x-6 gap-y-3">
        {linkedin && (
          <IconTooltip label={labels.linkedin}>
            <a
              href={linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={labels.linkedin}
              className={cn(buttonStyles("outline", "icon"), "size-10 md:size-10")}
            >
              <LinkedinIcon className="size-5" />
            </a>
          </IconTooltip>
        )}
        <dl className="grid gap-0.5 text-sm">
          <dt className="text-muted-foreground">{labels.role}</dt>
          <dd className="font-medium">
            {isEmployeeAdmin(employee.role) ? labels.roleAdmin : labels.roleUser}
          </dd>
        </dl>
      </div>
    </header>
  );
}
