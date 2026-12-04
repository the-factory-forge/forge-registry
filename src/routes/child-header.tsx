import { createFileRoute } from "@tanstack/react-router";
import { ContactRoundIcon, MapPinIcon, TerminalIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { buttonStyles } from "@/components/buttons";
import { CopyButton } from "@/components/copy-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { ChildHeader } from "@/components/layouts/child-header";
import { PageHero } from "@/components/pages/page-hero";
import { StatusPicker } from "@/components/status-picker";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const statuses = [
  { value: "planned", label: "Planned", tone: "info" },
  { value: "completed", label: "Completed", tone: "success" },
] as const;
const installPrefix = "pnpm dlx shadcn add";

function HeaderPreview({
  id,
  title,
  item,
  children,
}: {
  id: string;
  title: string;
  item: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2
        id={id}
        className="mb-3 scroll-mt-[calc(var(--showroom-header-height)+1rem)] text-lg font-semibold"
      >
        {title}
      </h2>
      <figure aria-labelledby={id} className="rounded-xl border border-border bg-card">
        <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-t-xl border-b border-border bg-secondary/40 px-4 py-2 sm:px-8">
          <span className="text-sm font-medium">Live preview</span>
          <div className="ms-auto flex max-w-full min-w-0 items-center gap-2 rounded-lg bg-primary/5 px-2 py-1">
            <TerminalIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <code className="min-w-0 text-xs select-all">
              {installPrefix} <span className="inline-block">{item}</span>
            </code>
            <CopyButton
              value={`${installPrefix} ${item}`}
              label={`Copy install command for ${title}`}
              copiedLabel="Install command copied."
            />
          </div>
        </figcaption>
        {children}
      </figure>
    </section>
  );
}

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
      navigation={
        <>
          <ShowroomLink href="/en/faq">FAQ page</ShowroomLink>
          <ShowroomLink href="/en/contact">Contact page</ShowroomLink>
        </>
      }
    >
      <ShowroomIntro title="Headers">
        Use the page header for public pages and the child header for record details.
      </ShowroomIntro>
      <div className="clear-both space-y-10">
        <HeaderPreview id="factory-page-header" title="Page header" item="@forge/page-hero">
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
            breadcrumbs={[{ label: "Page header", href: "/child-header#factory-page-header" }]}
            linkComponent={ShowroomLink}
          />
        </HeaderPreview>
        <HeaderPreview id="factory-child-header" title="Child header" item="@forge/child-header">
          <div className="px-4 py-6 sm:px-8 sm:py-8">
            <ChildHeader
              breadcrumb={{
                homeLabel: "All examples",
                items: [
                  { label: "Components", href: "/?category=Component" },
                  { label: "Site visit", href: "/child-header" },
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
        </HeaderPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/child-header")({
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
