"use client";
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- PDF pages are drawn on canvas with an accessible image role. */

import { MinusIcon, PlusIcon } from "lucide-react";
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useEffect, useRef, useState } from "react";

import { IconButton } from "@/components/buttons";
import { TablePagination } from "@/components/table-pagination";

const defaultLabels = {
  pages: "PDF pages",
  previousPage: "Previous PDF page",
  nextPage: "Next PDF page",
  zoomOut: "Zoom out",
  zoomIn: "Zoom in",
  zoom: "PDF zoom",
  page: "page",
  loading: "Loading PDF…",
  error: "Unable to display this PDF. Download the document to open it.",
};

export interface PdfPreviewProps {
  /** Base64 PDF bytes, identical to the document offered for download. */
  content: string;
  title: string;
  labels?: Partial<typeof defaultLabels>;
}

export function PdfPreview(props: PdfPreviewProps) {
  return <PdfDocument key={props.content} {...props} />;
}

function PdfDocument({ content, title, labels: overrides }: PdfPreviewProps) {
  const labels = { ...defaultLabels, ...overrides };
  const canvas = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [renderedPage, setRenderedPage] = useState(0);
  const [pageText, setPageText] = useState("");
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    let cancelled = false;
    let loading: PDFDocumentLoadingTask | undefined;
    void (async () => {
      const pdf = await import("pdfjs-dist");
      if (cancelled) return;
      pdf.GlobalWorkerOptions.workerSrc = workerUrl;
      loading = pdf.getDocument({
        data: Uint8Array.from(atob(content), (character) => character.charCodeAt(0)),
        useWasm: false,
      });
      const loaded = await loading.promise;
      if (!cancelled) setDocument(loaded);
    })().catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      void loading?.destroy();
    };
  }, [content]);

  useEffect(() => {
    if (!document) return;
    let cancelled = false;
    let rendering: RenderTask | undefined;
    void (async () => {
      const page = await document.getPage(pageNumber);
      if (cancelled || !canvas.current) return;
      const original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(1400 / original.width, 1800 / original.height),
      });
      canvas.current.width = Math.ceil(viewport.width);
      canvas.current.height = Math.ceil(viewport.height);
      rendering = page.render({ canvas: canvas.current, viewport });
      const [, text] = await Promise.all([rendering.promise, page.getTextContent()]);
      if (!cancelled) {
        setPageText(text.items.flatMap((item) => ("str" in item ? [item.str] : [])).join(" "));
        setRenderedPage(pageNumber);
      }
    })().catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      rendering?.cancel();
    };
  }, [document, pageNumber]);

  return (
    <section aria-label={title} className="min-w-0 space-y-3">
      {document && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TablePagination
            className="mt-0"
            page={pageNumber}
            pageCount={document.numPages}
            label={labels.pages}
            previousLabel={labels.previousPage}
            nextLabel={labels.nextPage}
            previousDisabled={pageNumber === 1}
            nextDisabled={pageNumber === document.numPages}
            onPrevious={() => setPageNumber((page) => Math.max(1, page - 1))}
            onNext={() => setPageNumber((page) => Math.min(document.numPages, page + 1))}
          />
          <div className="flex items-center gap-2">
            <IconButton
              label={labels.zoomOut}
              disabled={zoom <= 75}
              onClick={() => setZoom((value) => value - 25)}
            >
              <MinusIcon aria-hidden="true" />
            </IconButton>
            <output className="min-w-12 text-center text-sm tabular-nums" aria-label={labels.zoom}>
              {zoom} %
            </output>
            <IconButton
              label={labels.zoomIn}
              disabled={zoom >= 200}
              onClick={() => setZoom((value) => value + 25)}
            >
              <PlusIcon aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {labels.error}
        </p>
      ) : (
        renderedPage !== pageNumber && (
          <output className="block text-sm text-muted-foreground">{labels.loading}</output>
        )
      )}
      <figure
        className="max-h-[65dvh] overflow-auto rounded-md border border-border bg-muted/30 p-2"
        aria-busy={!error && renderedPage !== pageNumber}
      >
        <canvas
          ref={canvas}
          role="img"
          aria-label={`${title}, ${labels.page} ${pageNumber}`}
          data-rendered-page={renderedPage === pageNumber ? pageNumber : undefined}
          className={renderedPage === pageNumber && !error ? "mx-auto h-auto max-w-none" : "hidden"}
          style={{ width: `${zoom}%` }}
        />
        <figcaption className="sr-only">{pageText}</figcaption>
      </figure>
    </section>
  );
}
