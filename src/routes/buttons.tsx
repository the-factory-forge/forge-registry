import { createFileRoute } from "@tanstack/react-router";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useState } from "react";
import inventory from "virtual:showroom-button-inventory";

import { Button, FloatingToolbar, IconButton, type ButtonVariant } from "@/components/buttons";
import { CtaLink } from "@/components/cta-button";
import { DropdownMenuItem } from "@/components/dropdown-menu";
import { Image } from "@/components/image";
import { ContentSidebarToggle } from "@/components/layouts/content-sidebar-layout";
import { AgentConversationRow, agentsLabels } from "@/components/plugins/agents";
import { ShareButton } from "@/components/share-button";
import { SplitButton } from "@/components/split-button";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const variants = [
  ["Primary", "Save", "primary"],
  ["Secondary", "Duplicate", "secondary"],
  ["Outline", "Cancel", "outline"],
  ["Destructive", "Delete", "destructive"],
  ["Link", "Details", "link"],
] as const satisfies ReadonlyArray<readonly [string, string, ButtonVariant]>;

const controls = [
  ["Status toggle", "/status"],
  ["Copy email", "/copy-email-button"],
  ["Cookie preferences", "/cookie-banner"],
  ["Photo picker and crop", "/image-crop"],
  ["Pagination, sorting and search", "/table-pagination"],
  ["Selection and confirmed deletion", "/en/customers"],
  ["Menus, tabs and disclosures", "/en/admin/menus"],
  ["Calendar navigation and date selection", "/en/admin/reservations"],
  ["Agents conversation history", "/en/agents"],
  ["Intranet sidebar toggle", "/en/intranet-sidebar"],
  ["Authentication and sign-out", "/en/login"],
  ["Toast actions", "/action-toast"],
  ["Email calls to action", "/mailing"],
  ["Bexio sync", "/connectors/customers-bexio"],
  ["GitHub delivery", "/connectors/supports-github"],
] as const;

const photos = [
  { src: "/showroom/products/linen-notebook.jpg", alt: "Closed linen notebook" },
  { src: "/showroom/products/linen-notebook-open.jpg", alt: "Open linen notebook" },
  { src: "/showroom/products/maple-ruler.jpg", alt: "Maple ruler" },
];

function FloatingActionsExample() {
  const [index, setIndex] = useState(0);
  return (
    <div className="relative h-32 w-full max-w-60 overflow-hidden rounded-lg">
      <Image src={photos[index].src} alt={photos[index].alt} fill className="object-cover" />
      <FloatingToolbar aria-label="Photo navigation">
        <IconButton
          label="Previous photo"
          onClick={() => setIndex((index + photos.length - 1) % photos.length)}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </IconButton>
        <IconButton label="Next photo" onClick={() => setIndex((index + 1) % photos.length)}>
          <ChevronRightIcon aria-hidden="true" />
        </IconButton>
      </FloatingToolbar>
    </div>
  );
}

function ButtonsExample() {
  const [publishStatus, setPublishStatus] = useState("");
  const [actionsOpen, setActionsOpen] = useState(false);
  const [conversation, setConversation] = useState("projects");
  const [filter, setFilter] = useState("");
  const query = filter.trim().toLowerCase();
  const sources = inventory
    .map(({ file, buttons }) => ({
      file,
      buttons: file.toLowerCase().includes(query)
        ? buttons
        : buttons.filter(({ label, tag }) => (label + " " + tag).toLowerCase().includes(query)),
    }))
    .filter(({ buttons }) => buttons.length);

  return (
    <ShowroomPreview>
      <ShowroomIntro title="Buttons">
        Compare button styles and find each control in the registry and showroom.
      </ShowroomIntro>
      <div className="space-y-8">
        <ShowroomItemPreview
          id="factory-split-button-preview"
          title="Split button"
          item="@forge/split-button"
        >
          <form
            className="flex flex-wrap items-center gap-3 p-4 sm:px-8"
            onSubmit={(event) => {
              event.preventDefault();
              setPublishStatus("Published.");
            }}
          >
            <SplitButton
              type="submit"
              menuLabel="Publishing options"
              menu={
                <DropdownMenuItem onClick={() => setPublishStatus("Draft saved.")}>
                  <FileTextIcon aria-hidden="true" />
                  Save as draft
                </DropdownMenuItem>
              }
            >
              Publish
            </SplitButton>
            <output className="text-sm text-muted-foreground">{publishStatus}</output>
          </form>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-button-preview"
          title="Button variants"
          item="@forge/buttons"
        >
          <div className="min-w-0 space-y-8 p-4 sm:px-8">
            <section
              aria-label="Button styles"
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {variants.map(([title, label, variant]) => (
                <div
                  key={variant}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <span className="text-sm text-muted-foreground">{title}</span>
                  <Button variant={variant}>{label}</Button>
                </div>
              ))}
            </section>
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Labels and states</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Button>
                  <PlusIcon aria-hidden="true" />
                  Create
                </Button>
                <IconButton label="Edit">
                  <PencilIcon aria-hidden="true" />
                </IconButton>
                <IconButton label="Refresh">
                  <RefreshCwIcon aria-hidden="true" />
                </IconButton>
                <Button disabled>Unavailable</Button>
                <ContentSidebarToggle
                  label="Actions"
                  open={actionsOpen}
                  onOpenChange={setActionsOpen}
                />
              </div>
            </section>
            <section aria-labelledby="factory-button-layouts" className="space-y-3">
              <h2 id="factory-button-layouts" className="text-lg font-semibold">
                Button layouts
              </h2>
              <div className="flex flex-wrap gap-6">
                <div className="w-full max-w-60 space-y-2">
                  <h3 className="text-sm font-medium">Sidebar actions</h3>
                  <ul className="w-full max-w-60 space-y-1">
                    {[
                      ["projects", "Project updates", "Projects"],
                      ["employees", "Team directory", "Employees"],
                    ].map(([id, title, operationLabel]) => (
                      <li key={id}>
                        <AgentConversationRow
                          title={title}
                          operationId={id}
                          operationLabel={operationLabel}
                          current={conversation === id}
                          deleteLabel={agentsLabels.deleteConversation}
                          onSelect={() => setConversation(id)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="w-full max-w-60 space-y-2">
                  <h3 className="text-sm font-medium">Floating actions</h3>
                  <FloatingActionsExample />
                </div>
              </div>
            </section>
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-cta-links"
          title="Call-to-action links"
          item="@forge/cta-button"
        >
          <div className="flex flex-wrap items-center gap-2 p-4 sm:px-8">
            <CtaLink href="/en/contact">Contact</CtaLink>
            <CtaLink href="/en/faq" variant="secondary">
              FAQ
            </CtaLink>
            <CtaLink href="/en/products" variant="outline" size="lg">
              Browse products
            </CtaLink>
            <span className="rounded-xl bg-foreground p-2">
              <CtaLink href="/en/blogs" variant="onDark">
                Read articles
              </CtaLink>
            </span>
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-share-button"
          title="Share button"
          item="@forge/share-button"
        >
          <div className="p-4 sm:px-8">
            <ShareButton title="Registry buttons" text="Buttons catalog" />
          </div>
        </ShowroomItemPreview>
        <section aria-labelledby="factory-button-custom-controls" className="space-y-3">
          <h2 id="factory-button-custom-controls" className="text-lg font-semibold">
            Custom controls
          </h2>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {controls.map(([name, href]) => (
              <li key={href}>
                <a href={href} className="text-primary underline underline-offset-4">
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Button inventory</h2>
          <label className="block max-w-md space-y-1 text-sm">
            <span>Find a button, label or source file</span>
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="block min-h-10 w-full rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-ring"
            />
          </label>
          <p className="text-sm text-muted-foreground">
            {sources.reduce((sum, group) => sum + group.buttons.length, 0)} uses in {sources.length}{" "}
            files
          </p>
          {sources.map(({ file, buttons }) => (
            <details key={file} className="min-w-0 border-b border-border pb-2">
              <summary className="cursor-pointer text-sm break-all">
                {file} ({buttons.length})
              </summary>
              <ul className="mt-2 space-y-1 pl-4 text-sm">
                {buttons.map(({ tag, label, line }, index) => (
                  <li key={index} className="break-words">
                    <a
                      href={`https://github.com/the-factory-forge/forge-registry/blob/main/${file}#L${line}`}
                      className="text-primary underline underline-offset-4"
                    >
                      {tag} · L{line}
                    </a>
                    {label !== tag && <code className="ml-2 break-all">{label}</code>}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/buttons")({
  head: () =>
    showroomHead({
      title: "Buttons",
      description: "The registry button catalog and source inventory.",
      path: "/buttons",
    }),
  component: ButtonsExample,
});
