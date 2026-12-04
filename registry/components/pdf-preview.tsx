"use client";
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- PDF pages are drawn on canvas with an accessible image role. */

import { MinusIcon, PlusIcon } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFPageProxy, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { IconButton } from "@/components/buttons";
import { LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { cn } from "@/components/utils/cn";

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
  className?: string;
  viewportClassName?: string;
}

export function PdfPreview(props: PdfPreviewProps) {
  return <PdfDocument key={props.content} {...props} />;
}

function PdfDocument({
  content,
  title,
  labels: overrides,
  className,
  viewportClassName,
}: PdfPreviewProps) {
  const labels = { ...defaultLabels, ...overrides };
  const scroller = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<PDFPageProxy[]>([]);
  const [pageNumber, setPageNumber] = useState(1);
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
      const pages = await Promise.all(
        Array.from({ length: loaded.numPages }, (_, index) => loaded.getPage(index + 1)),
      );
      if (!cancelled) setPages(pages);
    })().catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      void loading?.destroy();
    };
  }, [content]);

  function moveToPage(number: number) {
    const page = scroller.current?.querySelector<HTMLElement>(`[data-pdf-page="${number}"]`);
    if (page) scroller.current?.scrollTo({ top: page.offsetTop });
  }

  return (
    <section aria-label={title} className={cn("min-w-0 space-y-3", className)}>
      {pages.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <TablePagination
            className="mt-0"
            page={pageNumber}
            pageCount={pages.length}
            label={labels.pages}
            previousLabel={labels.previousPage}
            nextLabel={labels.nextPage}
            previousDisabled={pageNumber === 1}
            nextDisabled={pageNumber === pages.length}
            onPrevious={() => moveToPage(Math.max(1, pageNumber - 1))}
            onNext={() => moveToPage(Math.min(pages.length, pageNumber + 1))}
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
        <ErrorBadge>{labels.error}</ErrorBadge>
      ) : pages.length === 0 ? (
        <LoadingBadge label={labels.loading} />
      ) : null}
      <div
        ref={scroller}
        role="region"
        aria-label={labels.pages}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users scroll the document with the browser's native scroll keys.
        tabIndex={0}
        className={cn(
          "relative max-h-[65dvh] space-y-4 overflow-auto rounded-md border border-border bg-muted/30 p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          viewportClassName,
        )}
        aria-busy={!error && pages.length === 0}
        onScroll={(event) => {
          const root = event.currentTarget;
          const middle = root.scrollTop + root.clientHeight / 2;
          const page = Array.from(root.children).find(
            (element) => (element as HTMLElement).offsetTop + element.clientHeight > middle,
          );
          if (page instanceof HTMLElement) setPageNumber(Number(page.dataset.pdfPage));
        }}
      >
        {!error && pages.length === 0 && (
          <LoadingSkeleton className="mx-auto aspect-[1/1.414] w-full max-w-2xl" />
        )}
        {!error &&
          pages.map((page, index) => (
            <PdfPage
              key={index}
              page={page}
              number={index + 1}
              title={`${title}, ${labels.page} ${index + 1}`}
              loadingLabel={labels.loading}
              zoom={zoom}
              scroller={scroller}
              onError={setError}
            />
          ))}
      </div>
    </section>
  );
}

function PdfPage({
  page,
  number,
  title,
  loadingLabel,
  zoom,
  scroller,
  onError,
}: {
  page: PDFPageProxy;
  number: number;
  title: string;
  loadingLabel: string;
  zoom: number;
  scroller: RefObject<HTMLDivElement | null>;
  onError: (error: boolean) => void;
}) {
  const figure = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [text, setText] = useState("");
  const viewport = page.getViewport({ scale: 1 });
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
        if (!entry.isIntersecting) setRendered(false);
      },
      { root: scroller.current, rootMargin: "100% 0px" },
    );
    if (figure.current) observer.observe(figure.current);
    return () => observer.disconnect();
  }, [scroller]);
  useEffect(() => {
    if (!visible || !canvas.current) return;
    let cancelled = false;
    let rendering: RenderTask | undefined;
    const element = canvas.current;
    void (async () => {
      const original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(1400 / original.width, 1800 / original.height),
      });
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      rendering = page.render({ canvas: element, viewport });
      const [, content] = await Promise.all([rendering.promise, page.getTextContent()]);
      if (!cancelled) {
        setText(content.items.flatMap((item) => ("str" in item ? [item.str] : [])).join(" "));
        setRendered(true);
      }
    })().catch(() => {
      if (!cancelled) onError(true);
    });
    return () => {
      cancelled = true;
      rendering?.cancel();
      element.width = 0;
      element.height = 0;
    };
  }, [page, visible, onError]);
  return (
    <figure
      ref={figure}
      data-pdf-page={number}
      className="relative mx-auto bg-background"
      style={{ width: `${zoom}%`, aspectRatio: `${viewport.width} / ${viewport.height}` }}
      aria-label={title}
      aria-busy={visible && !rendered}
    >
      {visible && !rendered && (
        <div className="absolute inset-0 flex items-center justify-center">
          <LoadingBadge label={loadingLabel} />
        </div>
      )}
      <canvas
        ref={canvas}
        role="img"
        aria-label={title}
        data-rendered-page={rendered && visible ? number : undefined}
        className={rendered && visible ? "block h-auto w-full" : "hidden"}
      />
      <figcaption className="sr-only">{text}</figcaption>
    </figure>
  );
}
