"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import { EllipsisIcon, DownloadIcon, EyeIcon, MailIcon } from "lucide-react";
import { XIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { IconButton, Button } from "@/components/buttons";
import { contentSidebarHeadingClass } from "@/components/layouts/content-sidebar-layout";
import { PdfPreview } from "@/components/pdf-preview";
import { offerLabels, type OfferLabels } from "@/components/plugins/accounting/offers/labels";
import { StatusBadge } from "@/components/plugins/customers/ui";
import { ErrorBadge, LoadingBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export function AccountingActionSection({
  headingId,
  title,
  headerAction,
  children,
}: {
  headingId: string;
  title: string;
  headerAction?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="pt-4 not-first:pt-6">
      <header
        className={cn(
          contentSidebarHeadingClass,
          "flex items-center justify-between gap-2",
          children && "mb-2 border-b border-border pb-3",
        )}
      >
        <h2 id={headingId}>{title}</h2>
        {headerAction}
      </header>
      {children && (
        <div className="flex flex-wrap gap-1 @min-[64rem]/content-sidebar:flex-col [&_:is(a,button)]:justify-start [&_:is(a,button)]:text-start">
          {children}
        </div>
      )}
    </div>
  );
}

export function AccountingPdfActions({
  headingId,
  labels,
  onGeneratePdf,
  pdfHref,
  pdfLoading,
  pdfFallback,
  filename,
  sent,
  pending,
  onSend,
  primarySend = false,
  sendBlocked,
  beforeSend,
  afterSend,
}: {
  headingId: string;
  labels: { close: string } & Pick<
    OfferLabels,
    "sendHeading" | "preparingPdf" | "preview" | "pdf" | "send" | "sent" | "emailStatus" | "failed"
  >;
  onGeneratePdf?: () => Promise<Blob>;
  pdfHref?: string;
  pdfLoading?: boolean;
  pdfFallback?: ReactNode;
  filename: string;
  sent: boolean;
  pending: boolean;
  primarySend?: boolean;
  sendBlocked?: string;
  beforeSend?: ReactNode;
  afterSend?: ReactNode;
  onSend?: () => Promise<unknown>;
}) {
  const request = useMutationAction();
  const preparing = pdfLoading || request.pending;
  const [preview, setPreview] = useState<string>();
  async function openPdf(mode: "preview" | "download") {
    if (preparing) return;
    await request.run(async () => {
      const blob = onGeneratePdf
        ? await onGeneratePdf()
        : await fetch(pdfHref!).then((response) => {
            if (!response.ok) throw new Error("PDF");
            return response.blob();
          });
      if (!blob.size || !request.isCurrent()) throw new Error("EMPTY_PDF");
      if (mode === "preview") {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result as string).split(",")[1]);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        if (request.isCurrent()) setPreview(data);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <h2 id={headingId} className="sr-only">
        {labels.sendHeading}
      </h2>
      {onGeneratePdf || pdfHref || pdfLoading ? (
        <>
          <Button variant="outline" disabled={preparing} onClick={() => void openPdf("preview")}>
            <EyeIcon aria-hidden="true" />
            {labels.preview}
          </Button>
          <Button variant="outline" disabled={preparing} onClick={() => void openPdf("download")}>
            <DownloadIcon aria-hidden="true" />
            {labels.pdf}
          </Button>
          {preparing && <LoadingBadge label={labels.preparingPdf ?? offerLabels.preparingPdf} />}
          <Dialog.Root
            open={!!preview}
            onOpenChange={(open) => {
              if (!open) setPreview(undefined);
            }}
          >
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/35" />
              <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[94dvh] w-[min(58rem,96vw)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xl">
                <div className="mb-3 flex items-center gap-3">
                  <Dialog.Title className="me-auto text-lg font-semibold">
                    {labels.preview}
                  </Dialog.Title>
                  <Dialog.Close render={<IconButton variant="secondary" label={labels.close} />}>
                    <XIcon />
                  </Dialog.Close>
                </div>
                {preview && (
                  <PdfPreview content={preview} title={filename} viewportClassName="h-[70dvh]" />
                )}
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      ) : (
        pdfFallback
      )}
      {(onSend || sent || beforeSend || afterSend) && (
        <div className="ms-auto flex flex-wrap items-center gap-1">
          {beforeSend}
          {onSend && !sent && sendBlocked && (
            <span className="text-sm text-muted-foreground">{sendBlocked}</span>
          )}
          {onSend && !sent && (
            <Button
              variant={primarySend ? "primary" : "outline"}
              disabled={preparing || pending || !!sendBlocked}
              onClick={() => void request.run(onSend)}
            >
              <MailIcon aria-hidden="true" />
              {labels.send}
            </Button>
          )}
          {sent && (
            <StatusBadge
              value="sent"
              options={[{ value: "sent", label: labels.sent }]}
              label={labels.emailStatus}
              className="bg-status-success text-status-success-foreground"
              successMessage=""
              errorMessage=""
            />
          )}
          {afterSend}
        </div>
      )}
      {!!request.error && <ErrorBadge>{labels.failed}</ErrorBadge>}
    </div>
  );
}

export function DocumentMenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger render={<IconButton label={label} className="shrink-0 print:hidden" />}>
        <EllipsisIcon />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={6} className="z-50">
          <Popover.Popup className="w-64 rounded-xl border border-border bg-card p-4 text-sm text-card-foreground shadow-lg print:hidden">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
