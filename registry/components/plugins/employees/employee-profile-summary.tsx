import { buttonStyles } from "@/components/buttons";
import { CopyEmailButton } from "@/components/copy-email-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { ChildHeader, type ChildHeaderProps } from "@/components/layouts/child-header";
import { LoadingSkeleton } from "@/components/loading-indicator";
import { EmployeeAvatar } from "@/components/plugins/employees/employee-avatar";
import {
  EmployeePhotoField,
  type EmployeePhotoFieldProps,
} from "@/components/plugins/employees/employee-photo-field";
import { getEmployeeRoleLabel, type EmployeeLabels } from "@/components/plugins/employees/labels";
import type { Employee } from "@/components/plugins/employees/schema";
import { LinkedinIcon } from "@/components/social-icons";
import { cn } from "@/components/utils/cn";

export { EmployeeAvatar };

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
  loading,
  breadcrumb,
  actions,
}: Pick<ChildHeaderProps, "breadcrumb" | "actions"> & {
  employee?: Employee | null;
  loading?: boolean;
  labels: EmployeeLabels;
  photo?: Omit<EmployeePhotoFieldProps, "src" | "avatar">;
}) {
  if (!employee) {
    return (
      <ChildHeader
        breadcrumb={breadcrumb}
        actions={actions}
        title={labels.editTitle}
        leading={loading && <LoadingSkeleton className="size-16 shrink-0 rounded-full" />}
        subtitle={loading && <LoadingSkeleton className="h-5 w-48 max-w-full" />}
        metadata={loading && <LoadingSkeleton className="h-5 w-20" />}
      />
    );
  }
  const linkedin = linkedInProfile(employee.linkedinUrl);
  const avatar = (
    <EmployeeAvatar
      employee={employee}
      className="size-16 bg-muted text-xl font-medium text-muted-foreground"
    />
  );
  return (
    <ChildHeader
      breadcrumb={breadcrumb}
      actions={actions}
      leading={
        photo ? <EmployeePhotoField {...photo} src={employee.image} avatar={avatar} /> : avatar
      }
      title={employee.name}
      subtitle={
        <div className="group/email flex w-fit max-w-full items-center gap-1">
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
      }
      metadata={
        <>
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
          <dl>
            <dt className="sr-only">{labels.role}</dt>
            <dd>{getEmployeeRoleLabel(employee.role, labels)}</dd>
          </dl>
        </>
      }
    />
  );
}
