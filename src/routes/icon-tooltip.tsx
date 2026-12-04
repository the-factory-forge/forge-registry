import { Dialog } from "@base-ui/react/dialog";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowRightIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { IconButton, buttonStyles } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { IconTooltip } from "@/components/icon-tooltip";
import { LivePreview } from "@/showroom/live-preview";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const buttonClass = buttonStyles("outline", "icon");

function IconTooltipExample() {
  const [edits, setEdits] = useState(0);
  return (
    <ShowroomPreview width="narrow">
      <ShowroomIntro title="Icon tooltip">
        Hover or tab to an icon for its label. Press Escape to dismiss the tooltip.
      </ShowroomIntro>
      <LivePreview title="Icon tooltip" item="@forge/icon-tooltip">
        <div className="min-w-0 space-y-6 p-4 sm:px-8">
          <div className="flex flex-wrap gap-2">
            <IconButton label="Edit example" onClick={() => setEdits(edits + 1)}>
              <PencilIcon className="size-4" aria-hidden="true" />
            </IconButton>
            <IconTooltip label="Open pagination example">
              <a
                href="/table-pagination"
                aria-label="Open pagination example"
                className={buttonClass}
              >
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </a>
            </IconTooltip>
            <IconButton label="Delete unavailable example" disabled>
              <Trash2Icon className="size-4" aria-hidden="true" />
            </IconButton>
            <Dialog.Root>
              <IconTooltip label="Delete example">
                <Dialog.Trigger
                  aria-label="Delete example"
                  className={buttonStyles("destructive", "icon")}
                >
                  <Trash2Icon className="size-4" aria-hidden="true" />
                </Dialog.Trigger>
              </IconTooltip>
              <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
                <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl bg-popover p-6 text-popover-foreground shadow-lg">
                  <div className="flex items-center justify-between gap-2">
                    <Dialog.Title className="text-lg font-semibold">Delete example</Dialog.Title>
                    <DialogCloseButton label="Close confirmation" />
                  </div>
                  <Dialog.Description>
                    This demo preserves the confirmation before a destructive action.
                  </Dialog.Description>
                  <Dialog.Close className={buttonStyles()}>Cancel</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
          <output className="block min-h-6 text-sm text-muted-foreground">
            Edit actions: {edits}
          </output>
        </div>
      </LivePreview>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/icon-tooltip")({
  head: () =>
    showroomHead({
      title: "Icon tooltip",
      description: "Hover and keyboard labels for icon-only actions.",
      path: "/icon-tooltip",
    }),
  component: IconTooltipExample,
});
