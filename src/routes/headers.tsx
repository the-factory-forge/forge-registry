import { createFileRoute } from "@tanstack/react-router";
import { ContactRoundIcon, MapPinIcon } from "lucide-react";
import { useState } from "react";

import { buttonStyles } from "@/components/buttons";
import { IconTooltip } from "@/components/icon-tooltip";
import { ChildHeader } from "@/components/layouts/child-header";
import { PageHero } from "@/components/pages/page-hero";
import { StatusPicker } from "@/components/status-picker";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const statuses = [
  { value: "planned", label: "Planned", tone: "info" },
  { value: "completed", label: "Completed", tone: "success" },
] as const;

function PreviewOption({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

function HeadersPreview() {
  const [status, setStatus] = useState<(typeof statuses)[number]["value"]>("planned");
  const [showActions, setShowActions] = useState(true);
  const [childSubtitle, setChildSubtitle] = useState(true);
  const [showCoordinator, setShowCoordinator] = useState(true);
  const [eyebrow, setEyebrow] = useState(true);
  const [pageSubtitle, setPageSubtitle] = useState(true);
  return (
    <ShowroomPreview
      controls={
        <>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-medium">Page header</legend>
            <PreviewOption label="Eyebrow" checked={eyebrow} onChange={setEyebrow} />
            <PreviewOption label="Subtitle" checked={pageSubtitle} onChange={setPageSubtitle} />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-medium">Child header</legend>
            <PreviewOption label="Actions" checked={showActions} onChange={setShowActions} />
            <PreviewOption label="Subtitle" checked={childSubtitle} onChange={setChildSubtitle} />
            <PreviewOption
              label="Icon and role"
              checked={showCoordinator}
              onChange={setShowCoordinator}
            />
          </fieldset>
        </>
      }
    >
      <ShowroomIntro title="Headers">
        Use the page header for public pages and the child header for record details.
      </ShowroomIntro>
      <div className="clear-both space-y-10">
        <ShowroomItemPreview id="factory-page-header" title="Page header" item="@forge/page-hero">
          <PageHero
            className="rounded-b-xl"
            title="Page header"
            eyebrow={eyebrow ? "Help" : undefined}
            subtitle={
              pageSubtitle
                ? "The shared header for FAQ, Contact, and other inner pages."
                : undefined
            }
            homeLabel="All components"
            homeHref="/"
            breadcrumbs={[{ label: "Page header", href: "/headers#factory-page-header" }]}
            linkComponent={ShowroomLink}
          />
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-child-header"
          title="Child header"
          item="@forge/child-header"
        >
          <div className="px-4 py-6 sm:px-8 sm:py-8">
            <ChildHeader
              breadcrumb={{
                homeLabel: "All examples",
                items: [
                  { label: "Components", href: "/?category=Component" },
                  { label: "Site visit", href: "/headers" },
                ],
                linkComponent: ShowroomLink,
              }}
              title="Site visit"
              metadata={
                showCoordinator && (
                  <>
                    <IconTooltip label="View coordinator profile">
                      <ShowroomLink
                        href="/en/employees/admin"
                        aria-label="View coordinator profile"
                        className={buttonStyles("outline", "icon")}
                      >
                        <ContactRoundIcon aria-hidden="true" className="size-4" />
                      </ShowroomLink>
                    </IconTooltip>
                    <span>Visit coordinator</span>
                  </>
                )
              }
              subtitle={
                childSubtitle && (
                  <span className="flex items-start gap-2">
                    <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    24 Station Road
                  </span>
                )
              }
              actions={
                showActions && (
                  <StatusPicker
                    value={status}
                    options={statuses}
                    label="Visit status"
                    onChange={setStatus}
                  />
                )
              }
            />
          </div>
        </ShowroomItemPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/headers")({
  head: ({ match }) =>
    showroomHead({
      title: "Headers",
      description:
        "Preview the child header for record details and the page header for FAQ, Contact and other public pages.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: HeadersPreview,
});
