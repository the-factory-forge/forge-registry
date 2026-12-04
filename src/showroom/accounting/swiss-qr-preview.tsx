import { useEffect, useState } from "react";

import { LoadingBadge } from "@/components/loading-indicator";
import { PdfPreview } from "@/components/pdf-preview";
import { ErrorBadge } from "@/components/status";
import { ShowroomPreview } from "@/showroom/showroom-preview";

export function SwissQrPreview() {
  const [content, setContent] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/showroom/accounting/swiss-qr-example.pdf", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("PDF unavailable");
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (!controller.signal.aborted)
          setContent(btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return (
    <ShowroomPreview
      controls={
        <a
          className="underline underline-offset-4"
          href="https://github.com/the-factory-forge/forge-registry/blob/main/docs/accounting-swiss-qr.md"
        >
          Installation and host setup
        </a>
      }
    >
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Accounting–Swiss QR</h1>
        <p className="text-sm text-muted-foreground">
          Example only. Public demonstration account — do not pay.
        </p>
        <a
          className="text-sm underline underline-offset-4"
          href="/showroom/accounting/swiss-qr-example.pdf"
          download
        >
          Download example
        </a>
        {failed ? (
          <ErrorBadge>Unable to load the example. Download the PDF to open it.</ErrorBadge>
        ) : content ? (
          <PdfPreview content={content} title="Swiss QR invoice example" />
        ) : (
          <LoadingBadge label="Loading PDF…" />
        )}
      </div>
    </ShowroomPreview>
  );
}
