"use client";

import { DownloadIcon, EyeIcon, LoaderCircleIcon, MailIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/buttons";
import { contentSidebarHeadingClass } from "@/components/layouts/content-sidebar-layout";
import type { OfferLabels } from "@/components/plugins/accounting/offers/labels";
import { StatusBadge } from "@/components/plugins/customers/ui";
import { cn } from "@/components/utils/cn";
import { buttonClass } from "@/components/utils/table-controls";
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
}: {
  headingId: string;
  labels: Pick<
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
  onSend?: () => Promise<unknown>;
}) {
  const request = useMutationAction();
  const preparing = pdfLoading || request.pending;
  async function openPdf(mode: "preview" | "download") {
    if (!onGeneratePdf || preparing) return;
    // Reserve the preview tab while the browser still has the user's activation.
    const tab = mode === "preview" ? window.open("about:blank", "_blank") : null;
    if (tab) tab.opener = null;
    const completed = await request.run(async () => {
      if (mode === "preview" && !tab) throw new Error("PREVIEW_BLOCKED");
      const blob = await onGeneratePdf();
      if (!blob.size) throw new Error("EMPTY_PDF");
      if (!request.isCurrent() || tab?.closed) return;
      const url = URL.createObjectURL(blob);
      try {
        if (tab) {
          tab.location.replace(url);
        } else {
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          link.click();
        }
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    });
    if (!completed) tab?.close();
  }
  return (
    <AccountingActionSection
      headingId={headingId}
      title={labels.sendHeading}
      headerAction={
        <output>
          {preparing && (
            <>
              <span className="sr-only">{labels.preparingPdf}</span>
              <LoaderCircleIcon className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            </>
          )}
        </output>
      }
    >
      {onGeneratePdf || (preparing && (pdfHref || pdfLoading)) ? (
        <>
          <Button variant="secondary" disabled={preparing} onClick={() => void openPdf("preview")}>
            <EyeIcon aria-hidden="true" />
            {labels.preview}
          </Button>
          <Button variant="secondary" disabled={preparing} onClick={() => void openPdf("download")}>
            <DownloadIcon aria-hidden="true" />
            {labels.pdf}
          </Button>
        </>
      ) : pdfHref ? (
        <>
          <a className={buttonClass} href={pdfHref} target="_blank" rel="noreferrer">
            <EyeIcon aria-hidden="true" />
            {labels.preview}
          </a>
          <a className={buttonClass} href={pdfHref} download={filename}>
            <DownloadIcon aria-hidden="true" />
            {labels.pdf}
          </a>
        </>
      ) : (
        pdfFallback
      )}
      {(onSend || sent) && (
        <div className="flex flex-wrap items-center gap-1">
          {onSend ? (
            <Button
              variant="secondary"
              className={sent ? undefined : "grow"}
              disabled={preparing || pending || sent}
              onClick={() => void request.run(onSend)}
            >
              <MailIcon aria-hidden="true" />
              {labels.send}
            </Button>
          ) : (
            <span className="px-3 py-2 text-sm">{labels.emailStatus}</span>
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
        </div>
      )}
      {!!request.error && (
        <p role="alert" className="text-sm text-destructive">
          {labels.failed}
        </p>
      )}
    </AccountingActionSection>
  );
}
