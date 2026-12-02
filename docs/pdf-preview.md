# PDF preview

Install `@forge/pdf-preview` for a local PDF reader with page navigation, zoom,
loading and error feedback. It uses PDF.js rather than the browser's native PDF
plugin, including when Chromium is configured to download PDFs automatically.

```tsx
import { PdfPreview } from "@/components/pdf-preview";

<PdfPreview content={base64Pdf} title="Invoice preview" />;
```

Pass the base64 PDF bytes already authorized by the host. Offer a download of
those same bytes beside the reader. Source selection, downloads, authorization,
filenames and document validation remain in the host. The reader changes no PDF.
`labels` accepts translations of its default English control and feedback text.

The consumer's bundler must support the Vite `?url` worker asset import. PDF.js
ships with the item; the worker is served locally. Preserve `worker-src 'self'`
and the host's existing worker policy. No external document service, blob fetch,
iframe permission or `object-src` relaxation is required. WASM is disabled, so
unusual documents requiring optional PDF.js codecs need separate acceptance.

`tests/pdf-preview.browser.mjs` covers native-viewer-disabled Chromium, restrictive
CSP, two pages, zoom, narrow/light/dark layouts and an invalid document. Customer
PDFs and the production/browser policy still require consumer verification.
